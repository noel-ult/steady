import type { MovementAxis } from '../vision/movement'
import type { TurnReading } from '../vision/turnDetector'
import { BLOCK_MS, FOCUS_MS } from './clock'
import { shiftHoldMs, type ShiftGuide } from './shiftGuide'

// Leave each spoken phrase time to finish in both languages. These are
// narration intervals, never a metronome or a prescribed movement rate.
const narrationMs = {
  findCentre: 3_000, smallTurn: 4_100, smallNod: 3_600, returnCentre: 2_900,
  otherWay: 4_200, bothWays: 5_000, comfortablePace: 5_800, restHead: 5_300,
}
export type TurnCue = keyof typeof narrationMs
export interface TurnGuide {
  stage: TurnReading['stage']
  cue: TurnCue
  since: number
  pairBaseline: number
  reminded: boolean
  alternated: boolean
  responded: boolean
  interruptions: number
}

// Check again as soon as a phrase has had room to finish. Rounding each
// phrase up to the next clock second can lose the chance to acknowledge
// both directions before the rest cutoff. No extra frames or polling.
export function nextSessionTick(elapsed: number, turn?: TurnGuide, shift?: ShiftGuide) {
  const nextSecond = (Math.floor(elapsed / 1000) + 1) * 1000
  const reviewAt = shift && shift.cue !== 'restHead' ? shift.since + shiftHoldMs[shift.cue]
    : turn ? turn.since + narrationMs[turn.cue] : nextSecond
  return reviewAt > elapsed ? Math.min(reviewAt, nextSecond) : nextSecond
}

export function beginGuide(now: number, pairs: number): TurnGuide {
  return { stage: 'settling', cue: 'findCentre', since: now, pairBaseline: pairs,
    reminded: false, alternated: false, responded: false, interruptions: 0 }
}

// Hold the same cue across lost → live flicker. A second interruption,
// or a first one late in a round, leaves the remaining time for rest.
export function interruptGuide(current: TurnGuide, now: number, pairs: number): TurnGuide {
  return {
    ...beginGuide(now, pairs), cue: 'restHead', interruptions: current.interruptions + 1,
    since: current.cue === 'restHead' ? current.since : now,
  }
}

// A camera reports motion, never a symptom or a reason to extend a round.
// Allow a return cue if a movement is still underway. Never chase the
// camera with rapid left/right prompts or ask for a bigger movement.
export function guideTurn(
  current: TurnGuide, axis: MovementAxis, now: number, stage: TurnReading['stage'], pairs: number,
): TurnGuide {
  const remaining = FOCUS_MS - now % BLOCK_MS
  const age = now - current.since
  const { cue } = current
  const next: TurnGuide = { ...current, stage }
  function say(cue: TurnCue): TurnGuide {
    return { ...next, cue, since: now, responded: false }
  }
  if (stage === 'settling' && current.stage !== 'settling') {
    // Lost the reference. Discard pending directions, even mid-sentence.
    return interruptGuide(current, now, pairs)
  }
  if (cue === 'restHead') {
    if (stage === 'ready' && current.interruptions === 1 &&
        age >= narrationMs.restHead && remaining >= narrationMs.findCentre + 7_500) {
      return say('findCentre')
    }
    return next
  }
  if (stage === 'away' && (cue === 'smallTurn' || cue === 'smallNod' || cue === 'otherWay')) next.responded = true
  if (stage === 'alternate' && cue === 'returnCentre') next.responded = true
  if (age < narrationMs[cue] || cue === 'comfortablePace' || cue === 'bothWays') return next
  if (stage === 'settling') return age >= 6_000 ? interruptGuide(current, now, pairs) : next
  if (stage === 'away') {
    if (!current.reminded && remaining >= narrationMs.returnCentre) {
      next.reminded = true
      return say('returnCentre')
    }
    return next
  }
  if (remaining < 7_500) return next
  if (stage === 'ready' && cue === 'findCentre') {
    return say(axis === 'vertical' ? 'smallNod' : 'smallTurn')
  }
  if (stage === 'alternate') {
    if (pairs > current.pairBaseline) return say('bothWays')
    if (!current.alternated) {
      next.alternated = true
      return say('otherWay')
    }
  }
  // No confirmed movement is a reason to ease off, never to insist.
  if (now % BLOCK_MS >= FOCUS_MS / 2) return say('comfortablePace')
  return next
}
