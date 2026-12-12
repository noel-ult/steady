import type { HeadPose } from '../vision/coachHead'
import type { MovementAxis } from '../vision/movement'

function ease(ms: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (ms - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

// One 12-second demonstration. The eyes shift first and keep looking at
// each target while the head catches up. Hold the last pose until replay.
export function shiftExamplePose(elapsedMs: number, axis: MovementAxis = 'horizontal'): HeadPose {
  const ms = Number.isFinite(elapsedMs) ? elapsedMs : 0
  // The sun is left or above, the leaf right or below. These angles
  // position the illustration only. They are never a target for the user.
  const leaf = axis === 'vertical' ? 12 : 15
  const sun = -leaf
  const gaze = sun * ease(ms, 500, 850) + (leaf - sun) * ease(ms, 6400, 6800)
  const head = sun * ease(ms, 3500, 5200) + (leaf - sun) * ease(ms, 9400, 11500)
  return axis === 'vertical'
    ? { yaw: 0, pitch: head, gazePitch: gaze }
    : { yaw: head, pitch: 0, gazeYaw: gaze }
}
