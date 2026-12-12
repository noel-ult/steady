import type { ShiftStage } from '../vision/shiftDetector'
import type { MovementAxis } from '../vision/movement'
import { BLOCK_MS, FOCUS_MS } from './clock'

export type ShiftCue = 'sunEyes' | 'sunHead' | 'leafEyes' | 'leafHead'
// Keep the detector's eyes/head phases independent of the words on screen.
// Text and narration use the same axis-specific instruction.
export function shiftInstruction(cue: ShiftCue | 'restHead', axis?: MovementAxis) {
  if (axis === 'vertical' && cue === 'sunHead') return 'sunHigh'
  if (axis === 'vertical' && cue === 'leafHead') return 'leafLow'
  return cue
}
export const shiftHoldMs = { sunEyes: 4000, sunHead: 5000, leafEyes: 4000, leafHead: 5000 }
export interface ShiftGuide {
  cue: ShiftCue | 'restHead'
  since: number
  stage: ShiftStage
  displacementDeg?: number
}

export function beginShifts(now: number): ShiftGuide {
  return { cue: 'sunEyes', since: now, stage: 'settling' }
}

export function restShifts(now: number): ShiftGuide {
  return { cue: 'restHead', since: now, stage: 'settling' }
}

export function interruptShifts(guide: ShiftGuide, elapsed: number, disconnected: boolean): ShiftGuide {
  if (guide.cue === 'restHead') return guide
  // A new camera may miss a frame while warming up. During the opening
  // eyes-only cue there is still time to acquire a fresh, stable reference.
  // Never extend the cue window or resume an interrupted head movement.
  if (!disconnected && guide.cue === 'sunEyes' && elapsed - guide.since < shiftHoldMs.sunEyes) {
    return beginShifts(guide.since)
  }
  return restShifts(elapsed)
}

// The first voice cue lasts up to 3.44s. Leave room for the whole phrase
// before asking the head to follow. The timing is never a speed target.
export function guideShifts(guide: ShiftGuide, elapsed: number, measured: boolean): ShiftGuide {
  const age = elapsed - guide.since
  const left = FOCUS_MS - elapsed % BLOCK_MS
  const { cue, stage } = guide
  if (cue === 'restHead' || age < shiftHoldMs[cue]) return guide
  if (cue === 'sunEyes' || cue === 'leafEyes') {
    if (left < shiftHoldMs.leafHead) return restShifts(elapsed)
    if (measured && stage !== 'ready') return age >= 6000 ? restShifts(elapsed) : guide
    return { cue: cue === 'sunEyes' ? 'sunHead' : 'leafHead', stage, since: elapsed }
  }
  if (cue === 'sunHead') {
    if (left < 9500) return restShifts(elapsed)
    if (!measured || stage === 'seen') return { cue: 'leafEyes', since: elapsed, stage: 'settling' }
  }
  if (cue === 'leafHead') return restShifts(elapsed)
  return guide
}
