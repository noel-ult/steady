import type { Intention, Lesson, Mode, Pattern, Phase, SessionSummary, TrackingStatus } from '../types'
import type { CameraIssue } from '../vision/camera'
import type { MovementAxis } from '../vision/movement'
import { BLOCK_MS, SETTLE_AFTER_MS, FOCUS_MS, PRACTICE_MS, STANDING_MS } from './clock'
import { SLOWER_DISPLAY_MS } from './pacing'
import { answerPicture, beginGuide, GUIDE_ROUNDS, newView, observation, type Guide } from './guide'
import type { LiveReading } from '../vision/liveMotion'

export interface Session {
  phase: Phase
  originMs: number | null
  elapsedMs: number
  paused: boolean
  earlyRest: boolean
  cueUntilMs: number
  cueCount: number
  camera: boolean
  previewSlot: boolean
  demo: boolean
  leaves: boolean
  axis?: MovementAxis
  pattern?: Pattern
  lesson?: Lesson
  lessonStart?: number
  guide?: Guide
  roundStartCount: number
  secondCue?: 'otherTurn' | 'otherNod' | 'comfortablePace'
  cycles: number
  moving: boolean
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
  | MovementAxis | 'clear' | 'restNow' | 'well' | 'followUp' | 'reportedOkay' | 'cameraOff'
  | Pattern | 'supported' | 'watch' | 'taught' | 'nextExample' | 'rewatch' | 'repeatStep' | 'finishLesson' | 'coachBack'
  | 'coaching' | 'slower' | 'earlyRest' | 'hidden'
  | 'beginGuide' | 'nextPicture' | 'firstPicture' | 'secondPicture' | 'skipPicture'
  | 'comfortable' | 'finishGuide' | 'guidePrompt' | 'observation'

export type Intent = { type: EventName }
  | { type: 'tracking', status: TrackingStatus, issue?: CameraIssue }
  | { type: 'movement', cycles: number, moving: boolean }
type Event = Intent & { now: number, seen?: LiveReading }

export function initialSession(unwell = false): Session {
  return {
    phase: unwell ? 'unwell' : 'home',
    originMs: null, elapsedMs: 0, paused: false, earlyRest: false,
    cueUntilMs: 0, cueCount: 0, camera: false, previewSlot: false, demo: false, leaves: false, tracking: 'off',
    trackedMs: 0, liveSinceMs: null, coaching: false, cycles: 0, roundStartCount: 0, moving: false,
  }
}

export function modeFor(phase: Phase): Mode {
  if (phase === 'home' || phase === 'unwell') return phase
  if (phase === 'choose' || phase === 'seated' || phase === 'buffer' || phase === 'settle'
    || phase === 'check' || phase === 'rise' || phase === 'afterRise') return 'standing'
  return 'practice'
}

export function isRunning(s: Session) {
  return s.originMs !== null && !s.paused
}
export function slowerVisible(s: Session) {
  return s.phase === 'focus' && !s.paused && s.elapsedMs < s.cueUntilMs && s.tracking === 'live'
}

function elapsed(s: Session, now: number) {
  if (s.originMs === null) return s.elapsedMs
  // A delayed timer must never skip a personal check-in. The synthetic
  // demonstration has no user exercising and can run continuously.
  const duration = modeFor(s.phase) === 'standing' ? STANDING_MS :
    s.demo ? PRACTICE_MS : Math.min(PRACTICE_MS, (Math.floor(s.elapsedMs / BLOCK_MS) + 1) * BLOCK_MS)
  return Math.min(duration, Math.max(s.elapsedMs, now - s.originMs))
}

function tracked(s: Session, now: number) {
  if (s.liveSinceMs === null || s.originMs === null) return s.trackedMs
  // A tracking callback may beat a delayed block timer. Never count time on
  // the far side of a check-in as coverage of a later round.
  const end = s.originMs + elapsed(s, now)
  return Math.min(end - s.originMs, s.trackedMs + Math.max(0, end - s.liveSinceMs))
}

function summarize(s: Session, now: number, outcome: SessionSummary['outcome']) {
  if (s.demo || s.guide || s.phase === 'example') return s.last
  const mode = modeFor(s.phase)
  const pending = s.phase === 'clarity' || s.phase === 'check' || s.phase === 'rise' || s.phase === 'afterRise'
  if ((mode !== 'practice' && mode !== 'standing') || (!pending && !s.paused && !isRunning(s))) return s.last
  const duration = elapsed(s, now)
  return {
    mode, outcome, activeSeconds: duration / 1000, slowerCueCount: s.cueCount,
    trackedSeconds: Math.min(duration, tracked(s, now)) / 1000,
    ...(mode === 'practice' && (s.trackedMs || s.liveSinceMs !== null) ? { cycles: s.cycles } : {}),
  } satisfies SessionSummary
}

function finishPractice(s: Session, now: number, outcome: 'completed' | 'stopped'): Session {
  return {
    ...initialSession(), phase: 'done', coaching: s.coaching, demo: s.demo,
    elapsedMs: elapsed(s, now), last: summarize(s, now, outcome),
  }
}

function stopCapture(s: Session): Session {
  return { ...s, camera: false, issue: undefined, tracking: 'off', moving: false, liveSinceMs: null }
}

// Loss or voluntary release invalidates the old reference immediately. Keep
// the time and completed returns, but never display a previous pose on re-entry.
function clearObservation(s: Session, seen?: LiveReading): Session {
  if (s.phase !== 'look' || !s.guide) return s
  const g = observation(s.guide, seen)
  return { ...s, guide: { ...g, motion: { ...g.motion, state: 'waiting' }, startReturns: g.motion.returns,
    followUp: g.followUp ? 'guideRest' : undefined } }
}

// Derive the current block from monotonic elapsed time. No interval count or
// hidden-tab time can force the user through the readiness question.
function advance(s: Session, now: number): Session {
  if (!isRunning(s)) return s
  const elapsedMs = elapsed(s, now)
  if (modeFor(s.phase) === 'standing') {
    if (elapsedMs >= STANDING_MS) return { ...s, elapsedMs, phase: 'check', originMs: null }
    return { ...s, elapsedMs, phase: elapsedMs < SETTLE_AFTER_MS ? 'buffer' : 'settle' }
  }
  const sameBlock = Math.floor(s.elapsedMs / BLOCK_MS) === Math.floor(elapsedMs / BLOCK_MS)
  if (!s.demo && !sameBlock) {
    const end = s.originMs! + elapsedMs
    return {
      ...s, elapsedMs, phase: 'clarity', originMs: null, tracking: 'off', moving: false,
      liveSinceMs: null, trackedMs: tracked(s, end), cueUntilMs: 0, earlyRest: false,
    }
  }
  if (elapsedMs >= PRACTICE_MS) return finishPractice(s, now, 'completed')
  const earlyRest = s.earlyRest && sameBlock
  const phase = earlyRest || elapsedMs % BLOCK_MS >= FOCUS_MS ? 'rest' : 'focus'
  // Give at most one follow-up per block. A missing return, a dropped face
  // or a delayed clock must never make a user hurry to catch up.
  const inBlock = elapsedMs % BLOCK_MS
  let secondCue = s.secondCue
  if (!s.demo && phase === 'focus' && inBlock >= FOCUS_MS / 2 && !secondCue) {
    const observed = s.tracking === 'live' && s.cycles > s.roundStartCount
    const timed = s.tracking === 'timed' && !s.issue
    if (inBlock < FOCUS_MS - 7500) {
      secondCue = observed || timed ? (s.axis === 'vertical' ? 'otherNod' : 'otherTurn') : 'comfortablePace'
    }
  }
  return { ...s, elapsedMs, phase, earlyRest, secondCue, moving: phase === 'focus' && s.moving,
    cueUntilMs: phase === 'rest' ? 0 : s.cueUntilMs }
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
      return s.phase === 'home' ? { ...s, phase: 'welcome' } : s
    case 'beginGuide':
      return s.phase === 'welcome' ? { ...s, phase: 'look', guide: beginGuide(now) } : s
    case 'guidePrompt': {
      if (s.phase !== 'look' || !s.guide || s.paused || s.guide.followUp) return s
      const g = observation(s.guide, event.seen)
      const back = s.camera && s.tracking === 'live' && g.motion.state !== 'waiting' && g.motion.returns > g.startReturns
      return { ...s, guide: { ...g, followUp: back ? 'guideBack' : 'guideRest' } }
    }
    case 'observation':
      return s.phase === 'look' && s.guide && !s.paused && s.tracking === 'live'
        ? { ...s, guide: observation(s.guide, event.seen) } : s
    case 'nextPicture':
      if (s.phase !== 'look' || !s.guide || s.paused) return s
      return { ...stopCapture(s), phase: 'recall',
        guide: { ...observation(s.guide, event.seen), cameraNext: s.camera && s.tracking === 'live' } }
    case 'firstPicture':
    case 'secondPicture':
    case 'skipPicture':
      return s.phase === 'recall' && s.guide ? { ...s, phase: 'comfort',
        guide: answerPicture(s.guide, type === 'firstPicture' ? 0 : type === 'secondPicture' ? 1 : undefined) } : s
    case 'comfortable': {
      if (s.phase !== 'comfort' || !s.guide) return s
      const g = { ...s.guide, comfortable: s.guide.comfortable + 1 }
      if (g.round + 1 === GUIDE_ROUNDS) return { ...s, phase: 'result', guide: { ...g, cameraNext: false } }
      return { ...s, phase: 'look', camera: g.cameraNext, tracking: g.cameraNext ? 'loading' : 'off',
        guide: newView({ ...g, round: g.round + 1 }, now) }
    }
    case 'finishGuide':
      if (!s.guide || s.phase === 'result') return s
      return { ...stopCapture(s), phase: 'result', paused: false,
        guide: { ...observation(s.guide, event.seen), cameraNext: false } }
    case 'coachBack': {
      const base = { ...initialSession(), coaching: s.coaching, last: s.last }
      if (s.phase === 'pattern') return { ...base, phase: 'welcome' }
      if (s.phase === 'example' || s.phase === 'advice') return { ...base, phase: 'pattern' }
      if (s.phase === 'target') return { ...base, phase: 'example', lesson: 'watchEnd' }
      if (s.phase === 'prepare') return { ...base, phase: 'target' }
      return s
    }
    case 'supported':
      return s.phase === 'welcome' ? { ...stopCapture(s), phase: 'pattern' } : s
    case 'gettingUp':
    case 'rolling':
    case 'unsure':
      return s.phase === 'pattern' ? { ...s, phase: 'advice', pattern: type } : s
    case 'watch':
      if (s.phase !== 'pattern' && s.phase !== 'advice') return s
      return { ...s, phase: 'example', pattern: undefined, lesson: 'watchTurn', lessonStart: now }
    case 'nextExample':
      if (s.phase !== 'example' || s.paused || s.lesson === 'watchEnd') return s
      return { ...s, lesson: s.lesson === 'watchTurn' ? 'watchNod' : 'watchEnd', lessonStart: now }
    case 'rewatch':
      if (s.phase !== 'example') return s
      return { ...s, lesson: 'watchTurn', lessonStart: now, paused: false }
    case 'repeatStep':
      if (s.phase !== 'example' || s.lesson === 'watchEnd' || s.paused) return s
      return { ...s, lessonStart: now }
    case 'finishLesson':
      return s.phase === 'example' ? { ...s, phase: 'planFirst', lesson: undefined, lessonStart: undefined, paused: false } : s
    case 'taught':
      // A deliberate affirmation is required. An example, a voice match and
      // even perfect camera tracking cannot put someone into a head exercise.
      return s.phase === 'example' ? { ...s, phase: 'target', lesson: undefined, lessonStart: undefined, paused: false } : s
    case 'horizontal':
    case 'vertical':
      return s.phase === 'prepare' ? { ...s, axis: type } : s
    case 'standing':
      return s.phase === 'home' ? { ...s, phase: 'choose' } : s
    case 'water':
    case 'medicine':
    case 'restroom':
    case 'walk':
      if (s.phase !== 'choose' && s.phase !== 'home') return s
      return { ...s, phase: 'seated', intention: type }
    case 'well':
      if (s.phase !== 'seated') return s
      return { ...s, phase: 'buffer', originMs: now }
    case 'demo':
      if (modeFor(s.phase) === 'standing') return s
      if (s.demo) return { ...initialSession(), last: s.last }
      // A judge can start a clean demonstration even if the live camera failed.
      // Keep the interrupted real session separate. Never reuse its stream.
      return {
        ...initialSession(), phase: 'focus', originMs: now, demo: true, camera: true, previewSlot: true,
        tracking: 'loading', leaves: true, axis: 'horizontal', last: summarize(s, now, 'stopped'),
      }
    case 'leaves':
      if (s.phase !== 'focus' || s.paused || s.tracking !== 'live') return s
      return { ...s, leaves: !s.leaves }
    case 'still':
      return s.leaves ? { ...s, leaves: false } : s
    case 'camera':
      if (s.paused || (s.phase !== 'look' && s.phase !== 'welcome' && s.phase !== 'prepare' && s.phase !== 'seated')) return s
      return s.camera ? stopCapture(clearObservation(s, event.seen))
        : { ...clearObservation(s, event.seen), camera: true, tracking: 'loading', issue: undefined }
    case 'cameraOff':
      if (s.guide?.cameraNext) return { ...s, guide: { ...s.guide, cameraNext: false } }
      return (modeFor(s.phase) === 'standing' || s.phase === 'welcome' || s.phase === 'look' || s.phase === 'prepare') && s.camera
        ? stopCapture(clearObservation(s, event.seen)) : s
    case 'movement':
      if (s.tracking !== 'live' || s.paused) return s
      if (s.phase === 'focus') {
        return { ...s, moving: event.moving, cycles: Math.max(s.cycles, event.cycles) }
      }
      return modeFor(s.phase) === 'standing' ? { ...s, moving: event.moving } : s
    case 'coaching':
      return { ...s, coaching: !s.coaching, cueUntilMs: 0 }
    case 'tracking':
      if (!s.camera || s.paused || s.phase === 'clarity') return s
      return {
        ...(event.status === 'live' ? s : clearObservation(s, event.seen)), tracking: event.status, issue: event.issue, moving: false,
        camera: event.status !== 'timed',
        // A dropped video frame can interrupt the synthetic clip. The layer
        // still disappears on loss and must earn a new quiet interval. Only
        // the clip may retain its opt-in. A lost live face clears it.
        leaves: s.leaves && event.status !== 'timed' && (s.demo || event.status !== 'lost'),
        trackedMs: tracked(s, now),
        liveSinceMs: event.status === 'live' && modeFor(s.phase) === 'practice' && isRunning(s) ? now : null,
        cueUntilMs: event.status === 'live' ? s.cueUntilMs : 0,
      }
    case 'start': {
      if (s.phase !== 'prepare' || !s.axis) return s
      // Do not let an ignored permission prompt block a timed start.
      const camera = s.camera && s.tracking === 'live'
      return {
        ...s, phase: 'focus', originMs: now, camera, previewSlot: camera,
        tracking: camera ? 'live' : 'timed', liveSinceMs: camera ? now : null,
      }
    }
    case 'restNow':
      if (s.phase === 'target') return { ...s, phase: 'planFirst' }
      return s.phase === 'clarity' ? finishPractice(s, now, 'stopped') : s
    case 'clear':
      if (s.phase === 'target') return { ...s, phase: 'prepare' }
      if (s.phase !== 'clarity') return s
      if (s.elapsedMs >= PRACTICE_MS) return finishPractice(s, now, 'completed')
      return { ...s, phase: 'focus', originMs: now - s.elapsedMs, secondCue: undefined,
        roundStartCount: s.cycles, tracking: s.camera ? 'loading' : 'timed' }
    case 'hidden':
      if (s.guide?.cameraNext) return { ...s, guide: { ...s.guide, cameraNext: false } }
      if (s.phase === 'welcome' || s.phase === 'prepare' || s.phase === 'clarity') return stopCapture(s)
      if (modeFor(s.phase) === 'standing') {
        // The device may have been put down after rising. Never prompt another rise.
        const hidden = stopCapture(s)
        if (s.phase === 'rise') return { ...hidden, phase: 'afterRise' }
        return isRunning(s) ? reduceSession(hidden, { type: 'pause', now }) : hidden
      }
      // fall through
    case 'pause': {
      if (s.phase === 'look' && s.guide && !s.paused)
        return { ...stopCapture(s), paused: true, guide: observation(s.guide, event.seen) }
      if (s.phase === 'example' && s.lesson !== 'watchEnd') return { ...s, paused: true }
      if (!isRunning(s)) return s
      const current = advance(s, now)
      if (!isRunning(current)) return current
      return {
        ...current, paused: true, originMs: null, cueUntilMs: 0, moving: false,
        trackedMs: tracked(s, now), liveSinceMs: null, tracking: 'off',
      }
    }
    case 'resume':
      if (!s.paused) return s
      if (s.phase === 'look' && s.guide) return { ...s, paused: false, guide: newView(s.guide, now) }
      if (s.phase === 'example') return { ...s, paused: false, lessonStart: now }
      return {
        ...s, paused: false, originMs: now - s.elapsedMs,
        tracking: s.camera ? 'loading' : modeFor(s.phase) === 'practice' ? 'timed' : 'off',
      }
    case 'tick':
      return advance(s, now)
    case 'steady':
      return s.phase === 'check' ? { ...s, phase: 'rise' } : s
    case 'followUp':
      return s.phase === 'rise' ? { ...s, phase: 'afterRise' } : s
    case 'reportedOkay':
      return s.phase === 'afterRise'
        ? { ...initialSession(), coaching: s.coaching, last: summarize(s, now, 'completed') } : s
    case 'slower':
    case 'earlyRest': {
      if (s.phase !== 'focus' || !s.coaching || s.tracking !== 'live' || !isRunning(s)) return s
      const current = advance(s, now)
      if (current.phase !== 'focus') return current
      if (type === 'earlyRest') return { ...current, phase: 'rest', earlyRest: true, cueUntilMs: 0, moving: false }
      // A caution cancels the opposite direction for the rest of this round.
      return { ...current, cueCount: s.cueCount + 1, cueUntilMs: current.elapsedMs + SLOWER_DISPLAY_MS,
        secondCue: s.demo ? undefined : 'comfortablePace' }
    }
  }
}
