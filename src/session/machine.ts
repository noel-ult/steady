import type { Intention, Mode, Phase, SessionSummary, TrackingStatus } from '../types'
import type { CameraIssue } from '../vision/camera'
import { BLOCK_MS, SETTLE_AFTER_MS, FOCUS_MS, PRACTICE_MS, STANDING_MS } from './clock'
import { SLOWER_DISPLAY_MS } from './pacing'

export interface Session {
  phase: Phase
  originMs: number | null
  elapsedMs: number
  paused: boolean
  earlyRest: boolean
  cueUntilMs: number
  cueCount: number
  camera: boolean
  demo: boolean
  leaves: boolean
  intention?: Intention
  tracking: TrackingStatus
  issue?: CameraIssue
  trackedMs: number
  liveSinceMs: number | null
  coaching: boolean
  last?: SessionSummary
}

type EventName = Mode | Intention | 'start' | 'pause' | 'resume' | 'tick' | 'steady' | 'camera'
  | 'demo' | 'leaves' | 'still' | 'forget'
  | 'coaching' | 'slower' | 'earlyRest' | 'hidden'

export type Intent = { type: EventName }
  | { type: 'tracking', status: TrackingStatus, issue?: CameraIssue }
type Event = Intent & { now: number }

export function initialSession(unwell = false): Session {
  return {
    phase: unwell ? 'unwell' : 'home',
    originMs: null, elapsedMs: 0, paused: false, earlyRest: false,
    cueUntilMs: 0, cueCount: 0, camera: false, demo: false, leaves: false, tracking: 'off',
    trackedMs: 0, liveSinceMs: null, coaching: false,
  }
}

export function modeFor(phase: Phase): Mode {
  if (phase === 'home' || phase === 'unwell') return phase
  if (phase === 'prepare' || phase === 'focus' || phase === 'rest' || phase === 'done') return 'practice'
  return 'standing'
}

export function isRunning(s: Session) {
  return s.originMs !== null && !s.paused
}
export function slowerVisible(s: Session) {
  return s.phase === 'focus' && !s.paused && s.elapsedMs < s.cueUntilMs && s.tracking === 'live'
}

function elapsed(s: Session, now: number) {
  if (s.originMs === null) return s.elapsedMs
  const duration = modeFor(s.phase) === 'practice' ? PRACTICE_MS : STANDING_MS
  return Math.min(duration, Math.max(s.elapsedMs, now - s.originMs))
}

function tracked(s: Session, now: number) {
  return s.trackedMs + (s.liveSinceMs === null ? 0 : Math.max(0, now - s.liveSinceMs))
}

function summarize(s: Session, now: number, outcome: SessionSummary['outcome']) {
  if (s.demo) return s.last
  const mode = modeFor(s.phase)
  if ((mode !== 'practice' && mode !== 'standing') || (!s.paused && !isRunning(s))) return s.last
  const duration = elapsed(s, now)
  const effectiveNow = s.originMs === null ? now : s.originMs + duration
  return {
    mode, outcome, activeSeconds: duration / 1000, slowerCueCount: s.cueCount,
    trackedSeconds: Math.min(duration, tracked(s, effectiveNow)) / 1000,
  } satisfies SessionSummary
}

function finish(s: Session, now: number, phase: 'done' | 'check'): Session {
  return {
    ...initialSession(), phase, coaching: s.coaching,
    intention: s.intention, demo: s.demo,
    elapsedMs: elapsed(s, now), last: summarize(s, now, 'completed'),
  }
}

// Derive the current block from monotonic elapsed time. No interval count or
// hidden-tab time can force the user through the readiness question.
function advance(s: Session, now: number): Session {
  if (!isRunning(s)) return s
  const elapsedMs = elapsed(s, now)
  if (modeFor(s.phase) === 'standing') {
    if (elapsedMs >= STANDING_MS) return finish(s, now, 'check')
    return { ...s, elapsedMs, phase: elapsedMs < SETTLE_AFTER_MS ? 'buffer' : 'settle' }
  }
  if (elapsedMs >= PRACTICE_MS) return finish(s, now, 'done')
  const sameBlock = Math.floor(s.elapsedMs / BLOCK_MS) === Math.floor(elapsedMs / BLOCK_MS)
  const earlyRest = s.earlyRest && sameBlock
  const phase = earlyRest || elapsedMs % BLOCK_MS >= FOCUS_MS ? 'rest' : 'focus'
  return { ...s, elapsedMs, phase, earlyRest, cueUntilMs: phase === 'rest' ? 0 : s.cueUntilMs }
}

export function reduceSession(s: Session, event: Event): Session {
  const { now, type } = event
  if (type === 'unwell' || type === 'home') {
    return {
      ...initialSession(type === 'unwell'), coaching: !s.demo && s.coaching,
      last: summarize(s, now, type === 'unwell' ? 'unwell' : 'stopped'),
    }
  }
  if (s.phase === 'unwell') return s
  switch (type) {
    case 'forget':
      return s.phase === 'home' ? { ...s, last: undefined } : s
    case 'practice':
      return s.phase === 'home' ? { ...s, phase: 'prepare' } : s
    case 'standing':
      return s.phase === 'home' ? { ...s, phase: 'choose' } : s
    case 'water':
    case 'medicine':
    case 'restroom':
    case 'walk':
      if (s.phase !== 'choose' && s.phase !== 'home') return s
      return { ...s, phase: 'buffer', intention: type, originMs: now }
    case 'demo':
      if (modeFor(s.phase) === 'standing') return s
      if (s.demo) return { ...initialSession(), last: s.last }
      // A judge can start a clean demonstration even if the live camera failed.
      // Keep the interrupted real session separate. Never reuse its stream.
      return {
        ...initialSession(), phase: 'focus', originMs: now, demo: true, camera: true,
        tracking: 'loading', leaves: true, last: summarize(s, now, 'stopped'),
      }
    case 'leaves':
      if (s.phase !== 'focus' || s.paused || s.tracking !== 'live') return s
      return { ...s, leaves: !s.leaves }
    case 'still':
      return s.leaves ? { ...s, leaves: false } : s
    case 'camera':
      if (s.phase !== 'prepare') return s
      return { ...s, camera: !s.camera, tracking: s.camera ? 'off' : 'loading', issue: undefined }
    case 'coaching':
      return { ...s, coaching: !s.coaching, cueUntilMs: 0 }
    case 'tracking':
      if (!s.camera || s.paused) return s
      return {
        ...s, tracking: event.status, issue: event.issue,
        camera: event.status !== 'timed',
        // A dropped video frame can interrupt the synthetic clip. The layer
        // still disappears on loss and must earn a new quiet interval. Only
        // the clip may retain its opt-in. A lost live face clears it.
        leaves: s.leaves && event.status !== 'timed' && (s.demo || event.status !== 'lost'),
        trackedMs: tracked(s, now),
        liveSinceMs: event.status === 'live' && isRunning(s) ? now : null,
        cueUntilMs: event.status === 'live' ? s.cueUntilMs : 0,
      }
    case 'start': {
      if (s.phase !== 'prepare') return s
      // Do not let an ignored permission prompt block a timed start.
      const camera = s.camera && s.tracking === 'live'
      return {
        ...s, phase: 'focus', originMs: now, camera,
        tracking: camera ? 'live' : 'timed', liveSinceMs: camera ? now : null,
      }
    }
    case 'hidden':
      if (s.phase === 'prepare') return { ...s, camera: false, tracking: 'off', issue: undefined }
      if (s.phase === 'rise') return { ...s, phase: 'check' }
      // fall through
    case 'pause': {
      if (!isRunning(s)) return s
      const current = advance(s, now)
      if (!isRunning(current)) return current
      return {
        ...current, paused: true, originMs: null, cueUntilMs: 0,
        trackedMs: tracked(s, now), liveSinceMs: null, tracking: 'off',
      }
    }
    case 'resume':
      if (!s.paused) return s
      return {
        ...s, paused: false, originMs: now - s.elapsedMs,
        tracking: s.camera ? 'loading' : modeFor(s.phase) === 'practice' ? 'timed' : 'off',
      }
    case 'tick':
      return advance(s, now)
    case 'steady':
      return s.phase === 'check' ? { ...s, phase: 'rise' } : s
    case 'slower':
    case 'earlyRest': {
      if (s.phase !== 'focus' || !s.coaching || s.tracking !== 'live' || !isRunning(s)) return s
      const current = advance(s, now)
      if (current.phase !== 'focus') return current
      if (type === 'earlyRest') return { ...current, phase: 'rest', earlyRest: true, cueUntilMs: 0 }
      return { ...current, cueCount: s.cueCount + 1, cueUntilMs: current.elapsedMs + SLOWER_DISPLAY_MS }
    }
  }
}
