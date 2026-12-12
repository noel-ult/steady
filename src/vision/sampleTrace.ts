import { MotionTracker, type MotionSample } from './angles'

// Synthetic yaw keyframes [milliseconds, degrees]. Both fast passages use
// small alternating turns, with a quiet interval between them.
const keyframes = [
  [0, 0], [1000, 8], [2000, -8],
  [2500, 27], [3000, -8],
  [4000, 3], [5100, -5], [6200, 0],
  [6700, -31], [7700, 31], [8700, -31], [9400, 12],
  [10000, 5],
]

export function sampleTrace(): MotionSample[] {
  const tracker = new MotionTracker()
  const samples: MotionSample[] = []
  let segment = 1
  for (let timestampMs = 0; timestampMs <= 10000; timestampMs += 100) {
    if (timestampMs > keyframes[segment][0]) segment++
    const [start, from] = keyframes[segment - 1]
    const [end, to] = keyframes[segment]
    const angle = (from + (to - from) * (timestampMs - start) / (end - start)) * Math.PI / 180
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const sample = tracker.measure({
      rows: 4, columns: 4,
      data: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1],
    }, timestampMs)
    if (sample) samples.push(sample)
  }
  return samples
}
