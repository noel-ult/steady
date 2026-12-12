import type { HeadPose } from '../vision/coachHead'

// Screen-left is negative. Both angles describe the illustrated character,
// never a target range, pace or measured eye movement for the viewer.
const sun = -15
const leaf = 15

function ease(ms: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (ms - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

// One 12-second demonstration. The eyes shift first and keep looking at
// each target while the head catches up. Hold the last pose until replay.
export function shiftExamplePose(elapsedMs: number): HeadPose {
  const ms = Number.isFinite(elapsedMs) ? elapsedMs : 0
  return {
    gazeYaw: sun * ease(ms, 500, 850) + (leaf - sun) * ease(ms, 6400, 6800),
    yaw: sun * ease(ms, 3500, 5200) + (leaf - sun) * ease(ms, 9400, 11500),
    pitch: 0,
  }
}
