// Short interface windows for a seated activity. Each rests indefinitely
// until the person confirms how they feel. They never lead into standing.
export const seatedMoves = ['toes', 'heels', 'hands'] as const
export const SEATED_STEP_MS = 10_000
export type SeatedMove = typeof seatedMoves[number]
export interface SeatedStep {
  movement: SeatedMove
  elapsed: number
  since: number | null
}

export function seatedStep(movement: SeatedMove, now: number): SeatedStep {
  return { movement, elapsed: 0, since: now }
}

export function stepTime(step: SeatedStep, now: number) {
  return step.since === null ? step.elapsed
    : Math.min(SEATED_STEP_MS, Math.max(step.elapsed, now - step.since))
}

export function nextSeatedMove(step: SeatedStep) {
  const next: SeatedMove | undefined = seatedMoves[seatedMoves.indexOf(step.movement) + 1]
  return next
}
