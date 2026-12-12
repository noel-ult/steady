import { BLOCK_MS, PRACTICE_MS } from './clock'

// The order makes exercises easy to find. Only the user chooses which
// movements to practise. Tracking never adds a step or changes its dose.
export const skills = ['turn', 'nod', 'sideShift', 'verticalShift'] as const
export type Skill = typeof skills[number]
export const skillInfo = {
  turn: { label: 'routineTurn', axis: 'horizontal', twoTargets: false, lesson: 'watchTurn' },
  nod: { label: 'routineNod', axis: 'vertical', twoTargets: false, lesson: 'watchNod' },
  sideShift: { label: 'routineSide', axis: 'horizontal', twoTargets: true, lesson: 'watchTurn' },
  verticalShift: { label: 'routineVertical', axis: 'vertical', twoTargets: true, lesson: 'watchTurn' },
} as const

export function toggleSkill(selection: readonly Skill[], skill: Skill) {
  return skills.filter(item => selection.includes(item) !== (item === skill))
}

export function practiceDuration(routine?: readonly Skill[]) {
  return routine?.length ? routine.length * BLOCK_MS : PRACTICE_MS
}

export function skillSettings(skill: Skill) {
  const { axis, twoTargets } = skillInfo[skill]
  return { axis, twoTargets }
}
