import type { Lesson } from '../types'
import { MAX_FRAME_GAP_MS, type MotionSample } from '../vision/angles'

export const LESSON_STEP_MS = 12_000

// These angles describe the character's animation. Never use them to score
// someone's movement, infer symptoms or ask them to match a range or speed.
export function examplePose(lesson: Lesson | undefined, elapsed: number) {
  const nod = lesson === 'watchNod'
  const delay = nod ? 2100 : 3500
  const t = (elapsed - delay) / (LESSON_STEP_MS - delay - 450)
  if (!lesson || lesson === 'watchEnd' || !(t > 0 && t < 1)) return { yaw: 0, pitch: 0 }
  const phase = Math.PI * 2 * t
  const wave = Math.sin(phase) * Math.sin(phase)
  const side = t < .5 ? 1 : -1
  return nod ? { yaw: 0, pitch: side * 14 * wave } : { yaw: side * 21 * wave, pitch: 0 }
}

// Mirror horizontal motion like a front-facing preview. Discard stale poses.
// This is a generic head, with no inference about the user's gaze or eyes.
export function mirrorPose(sample: MotionSample | undefined, now: number) {
  if (!sample || now < sample.timestampMs || now - sample.timestampMs > MAX_FRAME_GAP_MS)
    return { yaw: 0, pitch: 0 }
  return { yaw: -sample.smoothedYawDeg, pitch: sample.smoothedPitchDeg }
}
