import type { Intention, Lesson, Mode, Pattern, Phase, SessionSummary, TrackingStatus } from '../types'
import type { CameraIssue } from '../vision/camera'
import type { MovementAxis } from '../vision/movement'
import type { TurnReading } from '../vision/turnDetector'
import type { ShiftStage } from '../vision/shiftDetector'
import { beginShifts, guideShifts, interruptShifts, restShifts, type ShiftCue, type ShiftGuide } from './shiftGuide'
import { beginGuide, guideTurn, interruptGuide, type TurnGuide } from './turnGuide'
import { BLOCK_MS, SETTLE_AFTER_MS, FOCUS_MS, PRACTICE_MS, STANDING_MS } from './clock'
import { SLOWER_DISPLAY_MS } from './pacing'
import { practiceDuration, skillInfo, skillSettings, skills, toggleSkill, type Skill } from './routine'
import { nextSeatedMove, SEATED_STEP_MS, seatedStep, stepTime, type SeatedStep } from './seated'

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
  directExample?: boolean
  directPractice?: boolean
  routine?: readonly Skill[]
  tourIndex?: number
  adviceFromMenu?: boolean
  seatedStep?: SeatedStep
  clearRounds: number
  demo: boolean
  leaves: boolean
  axis?: MovementAxis
  pattern?: Pattern
  lesson?: Lesson
  lessonStart?: number
  turn?: TurnGuide
  twoTargets?: boolean
  shift?: ShiftGuide
  pairs: number
  secondCue?: 'otherTurn' | 'otherNod' | 'comfortablePace'
  cycles: number
  roundStart?: { cycles: number, pairs: number }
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
  | 'single' | 'selectRoutine' | 'tour' | 'previousExample' | 'startSkill' | 'retryCamera'
  | 'seatedIntro' | 'startSeated' | 'seatedOkay'
  | 'demo' | 'leaves' | 'still' | 'forget' | 'oneTarget' | 'twoTargets'
  | MovementAxis | 'clear' | 'blur' | 'restNow' | 'well' | 'followUp' | 'reportedOkay' | 'cameraOff'
  | Pattern | 'supported' | 'watch' | 'taught' | 'nextExample' | 'rewatch' | 'repeatStep' | 'finishLesson' | 'coachBack'
  | 'coaching' | 'slower' | 'earlyRest' | 'hidden'

export type Intent = { type: EventName }
  | { type: 'clear', timerOnly: true }
  | { type: 'selectSkill', skill: Skill }
  | { type: 'shiftStage', cue: ShiftCue, stage: ShiftStage, displacementDeg?: number }
  | { type: 'tracking', status: TrackingStatus, issue?: CameraIssue }
  | { type: 'movement', cycles: number, moving: boolean, stage?: TurnReading['stage'], pairs?: number }
type Event = Intent & { now: number }

export function initialSession(unwell = false): Session {
  return {
    phase: unwell ? 'unwell' : 'home',
    originMs: null, elapsedMs: 0, paused: false, earlyRest: false,
    cueUntilMs: 0, cueCount: 0, camera: false, previewSlot: false, clearRounds: 0, demo: false, leaves: false, tracking: 'off',
    trackedMs: 0, liveSinceMs: null, coaching: false, cycles: 0, pairs: 0, moving: false,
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
  return s.phase === 'focus' && !s.paused && s.elapsedMs < s.cueUntilMs && (s.tracking === 'live' || cameraStandby(s))
}

function elapsed(s: Session, now: number) {
  if (s.originMs === null) return s.elapsedMs
  // A delayed timer must never skip a personal check-in. The synthetic
  // demonstration has no user exercising and can run continuously.
  const duration = modeFor(s.phase) === 'standing' ? STANDING_MS :
    s.demo ? PRACTICE_MS : Math.min(practiceDuration(s.routine), (Math.floor(s.elapsedMs / BLOCK_MS) + 1) * BLOCK_MS)
  return Math.min(duration, Math.max(s.elapsedMs, now - s.originMs))
}

function tracked(s: Session, now: number) {
  if (s.liveSinceMs === null || s.originMs === null) return s.trackedMs
  // A tracking callback may beat a delayed block timer. Never count time on
  // the far side of a check-in as coverage of a later round.
  const limit = !s.demo && s.phase === 'focus' ? Math.floor(s.elapsedMs / BLOCK_MS) * BLOCK_MS + FOCUS_MS : Infinity
  const end = s.originMs + Math.min(elapsed(s, now), limit)
  return Math.min(end - s.originMs, s.trackedMs + Math.max(0, end - s.liveSinceMs))
}

function summarize(s: Session, now: number, outcome: SessionSummary['outcome']) {
  if (s.demo || s.phase === 'example' || s.seatedStep) return s.last
  const mode = modeFor(s.phase)
  const pending = s.phase === 'clarity' || s.phase === 'nextSkill' || s.phase === 'cameraConnect' ||
    s.phase === 'check' || s.phase === 'rise' || s.phase === 'afterRise'
  if ((mode !== 'practice' && mode !== 'standing') || (!pending && !s.paused && !isRunning(s))) return s.last
  const duration = elapsed(s, now)
  return {
    mode, outcome, activeSeconds: duration / 1000, slowerCueCount: s.cueCount,
    trackedSeconds: Math.min(duration, tracked(s, now)) / 1000,
    // A routine's internal count can combine returns and picture shifts.
    // The movement recorder totals each kind separately for the report.
    ...(!s.routine && s.twoTargets && mode === 'practice' ? { shifts: true as const } : {}),
    ...(!s.routine && mode === 'practice' && (s.trackedMs || s.liveSinceMs !== null) ? { cycles: s.cycles } : {}),
  } satisfies SessionSummary
}

function finishPractice(s: Session, now: number, outcome: 'completed' | 'stopped'): Session {
  return {
    ...initialSession(), phase: 'done', coaching: s.coaching, demo: s.demo, twoTargets: s.twoTargets,
    routine: s.routine, elapsedMs: elapsed(s, now), clearRounds: s.clearRounds, pairs: s.pairs, last: summarize(s, now, outcome),
  }
}

function stopCapture(s: Session): Session {
  return { ...s, camera: false, issue: undefined, tracking: 'off', moving: false, liveSinceMs: null, turn: undefined }
}

// Between movements retain the existing permission but disable video and
// inference. A manual retry on the next target is a fresh preview instead.
export function cameraStandby(s: Session) {
  return s.camera && !s.paused && !s.demo && (s.phase === 'rest' || s.phase === 'clarity' ||
    // A picture sequence ends at this cue. A one-target rest may still
    // recover with a fresh centre reading within the current exercise.
    (s.phase === 'focus' && s.shift?.cue === 'restHead') ||
    (s.phase === 'nextSkill' && s.tracking === 'off'))
}

function scheduledRest(s: Session, now: number): Session {
  if (s.demo || !s.camera) return s
  return { ...s, tracking: 'off', liveSinceMs: null, trackedMs: tracked(s, now), issue: undefined }
}

function tourStep(s: Session, index: number, now: number): Session {
  const skill = skills[index]
  if (!skill) return { ...s, lesson: 'watchEnd', tourIndex: skills.length, lessonStart: now, paused: false }
  return { ...s, phase: 'example', ...skillSettings(skill), lesson: skillInfo[skill].lesson,
    tourIndex: index, lessonStart: now, paused: false }
}

function continuePractice(s: Session, now: number): Session {
  // Re-enabling a video track can take several seconds. No cue, clock or
  // measurement begins until the first fresh result after the user's tap.
  if (s.camera && s.tracking !== 'live') {
    return { ...s, phase: 'cameraConnect', tracking: 'loading', issue: undefined, originMs: null,
      turn: undefined, shift: undefined, secondCue: undefined }
  }
  return { ...s, phase: 'focus', originMs: now - s.elapsedMs, secondCue: undefined,
    previewSlot: s.camera, roundStart: { cycles: s.cycles, pairs: s.pairs },
    turn: s.camera && !s.twoTargets ? beginGuide(s.elapsedMs, s.pairs) : undefined,
    shift: s.twoTargets ? beginShifts(s.elapsedMs) : undefined, tracking: s.camera ? 'live' : 'timed',
    liveSinceMs: s.camera ? now : null, issue: undefined }
}

function updateSeated(s: Session, now: number, pause: boolean): Session {
  if (!s.seatedStep || s.paused) return s
  const elapsed = stepTime(s.seatedStep, now)
  const done = elapsed >= SEATED_STEP_MS
  return { ...s, phase: done ? 'seatedCheck' : 'seatedMove', paused: !done && pause,
    seatedStep: { ...s.seatedStep, elapsed, since: done || pause ? null : s.seatedStep.since } }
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
      camera: s.camera && elapsedMs < practiceDuration(s.routine),
      liveSinceMs: null, trackedMs: tracked(s, end), cueUntilMs: 0, earlyRest: false, turn: undefined, shift: undefined,
    }
  }
  if (elapsedMs >= practiceDuration(s.routine)) return finishPractice(s, now, 'completed')
  const earlyRest = s.earlyRest && sameBlock
  const phase = earlyRest || elapsedMs % BLOCK_MS >= FOCUS_MS ? 'rest' : 'focus'
  // Only a session deliberately started without tracking uses timed directions.
  // Camera guidance waits for a new observation, even after a pause.
  const inBlock = elapsedMs % BLOCK_MS
  let secondCue = s.secondCue
  const shift = phase === 'focus' && s.shift ? guideShifts(s.shift, elapsedMs, s.tracking !== 'timed') : undefined
  let turn = phase === 'focus' ? s.turn : undefined
  if (turn && s.axis && s.tracking === 'live' && !secondCue) {
    turn = guideTurn(turn, s.axis, elapsedMs, turn.stage, s.pairs)
  } else if (!s.demo && !s.twoTargets && phase === 'focus' && s.tracking === 'timed' && !turn && !secondCue &&
      inBlock >= FOCUS_MS / 2 && inBlock < FOCUS_MS - 7500) {
    // A denied camera before Start still allows both timed directions.
    // A loss during practice keeps the interrupted guide until the check-in.
    secondCue = s.axis === 'vertical' ? 'otherNod' : 'otherTurn'
  }
  const resting = phase === 'rest' || shift?.cue === 'restHead'
  return { ...(resting ? scheduledRest(s, now) : s), elapsedMs, phase, earlyRest, secondCue, turn, shift, moving: phase === 'focus' && s.moving,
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
      return s.phase === 'home' ? { ...s, phase: 'activities' } : s
    case 'single':
      return s.phase === 'activities' ? { ...s, phase: 'welcome' } : s
    case 'selectRoutine':
      if (s.phase !== 'activities' && !(s.phase === 'example' && s.tourIndex !== undefined)) return s
      return { ...initialSession(), phase: 'selectRoutine', routine: s.routine ?? [], last: s.last, coaching: s.coaching }
    case 'selectSkill':
      return s.phase === 'selectRoutine' ? { ...s, routine: toggleSkill(s.routine ?? [], event.skill) } : s
    case 'tour':
      return s.phase === 'activities' || s.phase === 'selectRoutine' ? tourStep(s, 0, now) : s
    case 'seatedIntro':
      if (s.phase !== 'activities' && !(s.phase === 'advice' && s.pattern === 'gettingUp')) return s
      return { ...initialSession(), phase: 'seatedIntro', coaching: s.coaching, last: s.last,
        pattern: s.pattern, adviceFromMenu: s.adviceFromMenu, twoTargets: s.twoTargets }
    case 'startSeated':
      return s.phase === 'seatedIntro'
        ? { ...initialSession(), phase: 'seatedMove', coaching: s.coaching, last: s.last, seatedStep: seatedStep('toes', now) } : s
    case 'seatedOkay': {
      if (s.phase !== 'seatedCheck' || !s.seatedStep) return s
      const move = nextSeatedMove(s.seatedStep)
      return move ? { ...s, phase: 'seatedMove', seatedStep: seatedStep(move, now) }
        : { ...s, phase: 'seatedDone', seatedStep: undefined }
    }
    case 'oneTarget':
    case 'twoTargets':
      if (s.phase === 'activities') return { ...s, phase: 'welcome', twoTargets: type === 'twoTargets' }
      if (s.phase !== 'welcome' || !!s.twoTargets === (type === 'twoTargets')) return s
      return { ...stopCapture(s), twoTargets: type === 'twoTargets' }
    case 'coachBack': {
      const clean = { ...initialSession(), coaching: s.coaching, last: s.last }
      const base = { ...clean, twoTargets: s.twoTargets, adviceFromMenu: s.adviceFromMenu }
      if (s.phase === 'seatedIntro' && s.pattern === 'gettingUp') return { ...base, phase: 'advice', pattern: s.pattern }
      if (s.phase === 'welcome' || s.phase === 'selectRoutine' || s.phase === 'seatedIntro' ||
          (s.phase === 'pattern' && s.adviceFromMenu)) return { ...clean, phase: 'activities' }
      if (s.phase === 'example' && s.tourIndex !== undefined)
        return s.routine ? { ...clean, phase: 'selectRoutine', routine: s.routine } : { ...clean, phase: 'activities' }
      if (s.phase === 'pattern') return { ...base, phase: 'welcome' }
      if (s.phase === 'example') return { ...base, phase: s.directExample ? 'welcome' : 'pattern' }
      if (s.phase === 'advice') return { ...base, phase: 'pattern' }
      if (s.phase === 'target' && s.routine) return { ...clean, phase: 'selectRoutine', routine: s.routine }
      if (s.phase === 'prepare' && s.routine) return { ...base, phase: 'target', routine: s.routine, axis: s.axis }
      if (s.phase === 'target') return s.directPractice ? { ...base, phase: 'welcome' }
        : { ...base, phase: 'example', directExample: s.directExample, lesson: 'watchEnd' }
      if (s.phase === 'prepare') return { ...base, phase: 'target', directExample: s.directExample, directPractice: s.directPractice }
      return s
    }
    case 'supported':
      if (s.phase === 'activities') return { ...s, phase: 'pattern', adviceFromMenu: true }
      return s.phase === 'welcome' ? { ...stopCapture(s), phase: 'pattern' } : s
    case 'gettingUp':
    case 'rolling':
    case 'unsure':
      return s.phase === 'pattern' ? { ...s, phase: 'advice', pattern: type } : s
    case 'watch':
      if (s.phase === 'activities' || s.phase === 'selectRoutine') return tourStep(s, 0, now)
      if (s.phase !== 'welcome' && s.phase !== 'pattern' && s.phase !== 'advice') return s
      // The preview is an illustration only. Choosing to watch always releases the mirror.
      return { ...stopCapture(s), phase: 'example', directExample: s.phase === 'welcome',
        pattern: undefined, lesson: 'watchTurn', lessonStart: now }
    case 'nextExample':
      if (s.phase !== 'example' || s.paused || s.lesson === 'watchEnd') return s
      if (s.tourIndex !== undefined) return tourStep(s, s.tourIndex + 1, now)
      return { ...s, lesson: !s.twoTargets && s.lesson === 'watchTurn' ? 'watchNod' : 'watchEnd', lessonStart: now }
    case 'previousExample':
      return s.phase === 'example' && !s.paused && s.tourIndex !== undefined && s.tourIndex > 0
        ? tourStep(s, s.tourIndex - 1, now) : s
    case 'rewatch':
      if (s.phase !== 'example' || s.paused) return s
      if (s.tourIndex !== undefined) return tourStep(s, 0, now)
      return { ...s, lesson: 'watchTurn', lessonStart: now, paused: false }
    case 'repeatStep':
      if (s.phase !== 'example' || s.lesson === 'watchEnd' || s.paused) return s
      return { ...s, lessonStart: now }
    case 'finishLesson':
      if (s.phase === 'example' && s.tourIndex !== undefined)
        return { ...initialSession(), phase: 'activities', coaching: s.coaching, last: s.last }
      return s.phase === 'example' ? { ...s, phase: 'planFirst', lesson: undefined, lessonStart: undefined, paused: false } : s
    case 'taught':
      // A deliberate affirmation is required. An example, a voice match and
      // even perfect camera tracking cannot put someone into a head exercise.
      if (s.phase === 'selectRoutine' && s.routine?.length) {
        return { ...s, ...skillSettings(s.routine[0]), phase: 'target' }
      }
      if (s.tourIndex !== undefined || (s.phase !== 'welcome' && s.phase !== 'example')) return s
      return { ...stopCapture(s), phase: 'target', directPractice: s.phase === 'welcome',
        lesson: undefined, lessonStart: undefined, paused: false }
    case 'horizontal':
    case 'vertical':
      return s.phase === 'prepare' && !s.twoTargets && !s.routine ? { ...s, axis: type } : s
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
      if (!s.demo || s.phase !== 'focus' || s.paused || s.tracking !== 'live') return s
      return { ...s, leaves: !s.leaves }
    case 'still':
      return s.leaves ? { ...s, leaves: false } : s
    case 'camera':
      if (s.phase !== 'welcome' && s.phase !== 'prepare' && s.phase !== 'seated') return s
      return s.camera ? stopCapture(s) : { ...s, camera: true, tracking: 'loading', issue: undefined }
    case 'retryCamera':
      return s.phase === 'nextSkill' && !s.camera
        ? { ...s, camera: true, tracking: 'loading', issue: undefined } : s
    case 'cameraOff':
      return (modeFor(s.phase) === 'standing' || s.phase === 'welcome' || s.phase === 'prepare' || s.phase === 'clarity' || s.phase === 'nextSkill'
        || (s.paused && !s.demo)) && s.camera
        ? stopCapture(s) : s
    case 'shiftStage': {
      const guide = s.shift
      if (!s.twoTargets || !guide || s.demo || s.phase !== 'focus' || s.paused || s.tracking !== 'live'
        || s.originMs === null || !Number.isFinite(now) || now < s.originMs + guide.since
        || guide.cue !== event.cue || guide.stage === 'seen' || guide.stage === event.stage) return s
      const progress = elapsed(s, now)
      if (progress >= Math.floor(s.elapsedMs / BLOCK_MS) * BLOCK_MS + FOCUS_MS) return advance(s, now)
      const eyes = guide.cue.endsWith('Eyes')
      if (eyes && (event.stage === 'moving' || event.stage === 'seen')) return s
      const shift = !eyes && event.stage === 'settling'
        ? restShifts(progress) : { ...guide, stage: event.stage,
            displacementDeg: event.stage === 'seen' ? event.displacementDeg : undefined }
      if (shift.cue === 'restHead') return { ...scheduledRest(s, now), shift }
      return { ...s, shift, cycles: s.cycles + (event.stage === 'seen' ? 1 : 0) }
    }
    case 'movement':
      if (s.tracking !== 'live' || s.paused || s.twoTargets) return s
      if (s.phase === 'focus' && !s.demo) {
        const progress = elapsed(s, now)
        // Discard an observation that beat the next rest timer.
        if (progress >= (Math.floor(s.elapsedMs / BLOCK_MS) * BLOCK_MS) + FOCUS_MS) return advance(s, now)
        const pairs = Math.max(s.pairs, event.pairs ?? 0)
        const turn = s.turn && event.stage && s.axis
          ? guideTurn(s.turn, s.axis, progress, event.stage, pairs) : s.turn
        return { ...s, turn, pairs, moving: event.moving, cycles: Math.max(s.cycles, event.cycles) }
      }
      return modeFor(s.phase) === 'standing' ? { ...s, moving: event.moving } : s
    case 'coaching':
      return { ...s, coaching: !s.coaching, cueUntilMs: 0 }
    case 'tracking':
      if (!s.camera || s.paused) return s
      if (cameraStandby(s)) {
        return event.status === 'timed' ? { ...stopCapture(s), issue: event.issue } : s
      }
      if (s.phase === 'cameraConnect') {
        if (event.status === 'live') return continuePractice({ ...s, tracking: 'live' }, now)
        if (event.status === 'timed') return { ...stopCapture(s), phase: 'nextSkill', issue: event.issue }
        return { ...s, tracking: event.status, issue: event.issue }
      }
      return {
        ...s, tracking: event.status, issue: event.issue, moving: false,
        turn: s.turn && (event.status === 'lost' || event.status === 'timed')
          ? interruptGuide(s.turn, elapsed(s, now), s.pairs) : s.turn,
        shift: s.shift && (event.status === 'lost' || event.status === 'timed')
          ? interruptShifts(s.shift, elapsed(s, now), event.status === 'timed') : s.shift,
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
        turn: camera && !s.twoTargets ? beginGuide(0, 0) : undefined,
        shift: s.twoTargets ? beginShifts(0) : undefined,
        tracking: camera ? 'live' : 'timed', liveSinceMs: camera ? now : null,
      }
    }
    case 'blur':
    case 'restNow':
      // A spoken stop can arrive after the rest or check-in has begun.
      if (s.demo) return s
      if (s.seatedStep) return { ...initialSession(), phase: 'seatedDone', last: s.last, coaching: s.coaching }
      if (s.phase === 'target' || s.phase === 'prepare') return { ...stopCapture(s), phase: 'planFirst' }
      return s.phase === 'focus' || s.phase === 'rest' || s.phase === 'clarity' || s.phase === 'nextSkill' || s.phase === 'cameraConnect'
        ? finishPractice(s, now, 'stopped') : s
    case 'startSkill':
      if (s.phase !== 'nextSkill' || (s.camera && s.tracking !== 'off' && s.tracking !== 'live')) return s
      return continuePractice(s, now)
    case 'clear':
      if (s.phase === 'target') return { ...s, phase: 'prepare', axis: s.routine ? s.axis : s.twoTargets ? 'horizontal' : undefined }
      if (s.phase !== 'clarity') return s
      // A clear report belongs only to the round just completed. Baseline clarity,
      // pose estimates, timer events and unconfirmed rounds are never counted.
      if (s.elapsedMs >= practiceDuration(s.routine)) return finishPractice({ ...s, clearRounds: s.clearRounds + 1 }, now, 'completed')
      if (!s.routine && 'timerOnly' in event && event.timerOnly) {
        return continuePractice({ ...stopCapture(s), clearRounds: s.clearRounds + 1 }, now)
      }
      if (s.routine || (s.previewSlot && !s.camera)) {
        // Clarity refers to the *previous* exercise. Check the new target
        // while stationary. A fresh tap is needed before restarting capture.
        const skill = s.routine?.[s.elapsedMs / BLOCK_MS]
        return { ...s, phase: 'nextSkill', ...(skill && skillSettings(skill)), clearRounds: s.clearRounds + 1,
          secondCue: undefined }
      }
      return continuePractice({ ...s, clearRounds: s.clearRounds + 1 }, now)
    case 'hidden':
      if (s.phase === 'cameraConnect') return { ...stopCapture(s), phase: 'nextSkill' }
      if (s.phase === 'welcome' || s.phase === 'prepare' || s.phase === 'clarity' || s.phase === 'nextSkill') return stopCapture(s)
      if (modeFor(s.phase) === 'standing') {
        // The device may have been put down after rising. Never prompt another rise.
        const hidden = stopCapture(s)
        if (s.phase === 'rise') return { ...hidden, phase: 'afterRise' }
        return isRunning(s) ? reduceSession(hidden, { type: 'pause', now }) : hidden
      }
      // fall through
    case 'pause': {
      if (s.phase === 'seatedMove') return updateSeated(s, now, true)
      if (s.phase === 'example' && s.lesson !== 'watchEnd') return { ...s, paused: true }
      if (!isRunning(s)) return s
      const current = advance(s, now)
      if (!isRunning(current)) return current.phase === 'clarity' ? stopCapture(current) : current
      return {
        ...current, paused: true, originMs: null, cueUntilMs: 0, moving: false, turn: undefined,
        // A paused picture sequence can only resume at rest. Do not
        // request a new stream until the user chooses another exercise.
        camera: current.camera && (s.demo || (current.phase !== 'rest' && !current.twoTargets)),
        shift: undefined,
        trackedMs: tracked(s, now), liveSinceMs: null, tracking: 'off',
      }
    }
    case 'resume':
      if (!s.paused) return s
      if (s.phase === 'seatedMove' && s.seatedStep)
        return { ...s, paused: false, seatedStep: { ...s.seatedStep, since: now - s.seatedStep.elapsed } }
      if (s.phase === 'example') return { ...s, paused: false, lessonStart: now }
      return {
        ...s, paused: false, originMs: now - s.elapsedMs,
        turn: s.camera && !s.demo && !s.twoTargets && s.phase === 'focus' ? beginGuide(s.elapsedMs, s.pairs) : undefined,
        shift: s.twoTargets && s.phase === 'focus' ? restShifts(s.elapsedMs) : undefined,
        tracking: s.camera ? 'loading' : modeFor(s.phase) === 'practice' ? 'timed' : 'off',
      }
    case 'tick':
      if (s.phase === 'seatedMove') return updateSeated(s, now, false)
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
      if (current.phase !== 'focus' || current.turn?.cue === 'restHead' || current.shift?.cue === 'restHead') return current
      if (type === 'earlyRest') return { ...scheduledRest(current, now), phase: 'rest', earlyRest: true, cueUntilMs: 0, moving: false, shift: undefined }
      // A caution cancels the opposite direction for the rest of this round.
      return { ...(current.shift ? scheduledRest(current, now) : current),
        cueCount: s.cueCount + 1, cueUntilMs: current.elapsedMs + SLOWER_DISPLAY_MS,
        shift: current.shift ? restShifts(current.elapsedMs) : undefined,
        secondCue: s.demo || s.twoTargets ? undefined : 'comfortablePace' }
    }
  }
}
