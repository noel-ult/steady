import type { LiveReading } from '../vision/liveMotion'

// Simple familiar silhouettes. The next picture never appeared in the previous question.
const pairs = [['sun', 'leaf'], ['house', 'cup'], ['fish', 'flower']] as const
export type Picture = (typeof pairs)[number][number]
export const GUIDE_ROUNDS = pairs.length
export const GUIDE_FOLLOW_UP_MS = 12_000
export const GUIDE_PAUSE_MS = 60_000

export interface Guide {
  start: number
  seed: number
  round: number
  matched: number
  answered: number
  comfortable: number
  response?: 'match' | 'different' | 'skipped'
  followUp?: 'guideBack' | 'guideRest'
  cameraNext: boolean
  motion: LiveReading
  referenced: boolean
  startReturns: number
}

export function beginGuide(now: number): Guide {
  return {
    start: now, seed: Math.floor(now) % 192, round: 0, matched: 0, answered: 0, comfortable: 0,
    cameraNext: false, motion: { state: 'waiting', samples: 0, returns: 0, trackedMs: 0 },
    referenced: false, startReturns: 0,
  }
}

// Separate bits choose the picture and its position. Repaints, language
// changes, pauses and late camera frames must not alter an answer.
export function question({ seed, round }: Guide) {
  const [a, b] = pairs[((seed >> 6) + round) % GUIDE_ROUNDS]
  return {
    target: (seed >> round) & 1 ? a : b,
    choices: (seed >> (round + 3)) & 1 ? [a, b] : [b, a],
  }
}

export function answerPicture(g: Guide, index?: 0 | 1): Guide {
  if (index === undefined) return { ...g, response: 'skipped' }
  const { choices, target } = question(g)
  const correct = choices[index] === target
  return { ...g, response: correct ? 'match' : 'different', matched: g.matched + Number(correct), answered: g.answered + 1 }
}

export function observation(g: Guide, reading?: LiveReading): Guide {
  if (!reading) return g
  return { ...g, motion: reading, referenced: g.referenced || reading.state !== 'waiting' }
}

export function newView(g: Guide, now: number): Guide {
  return {
    ...g, start: now, followUp: undefined, startReturns: g.motion.returns,
    motion: { ...g.motion, state: 'waiting' }, cameraNext: false, response: undefined,
  }
}
