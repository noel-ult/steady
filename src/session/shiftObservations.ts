import type { ShiftGuide } from './shiftGuide'

export type ShiftObservation =
  | { state: 'notPrompted' | 'notSeen' }
  | { state: 'seen', displacementDeg?: number }

export interface ShiftObservations {
  sun: ShiftObservation
  leaf: ShiftObservation
}

// The names identify the prompt on screen. A head turn cannot establish
// which picture was seen, eye movement, or even the intended direction.
export function emptyObservations(): ShiftObservations {
  return { sun: { state: 'notPrompted' }, leaf: { state: 'notPrompted' } }
}

export function observeCue(observations: ShiftObservations, shift?: ShiftGuide) {
  if (shift?.cue !== 'sunHead' && shift?.cue !== 'leafHead') return
  const key = shift.cue === 'sunHead' ? 'sun' : 'leaf'
  if (observations[key].state === 'seen') return
  const degrees = shift.displacementDeg
  observations[key] = shift.stage === 'seen'
    ? { state: 'seen', displacementDeg: degrees !== undefined && degrees > 0 && degrees <= 180 ? degrees : undefined }
    : { state: 'notSeen' }
}
