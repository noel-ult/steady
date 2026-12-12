import { MotionTracker, POSE_ALPHA, type MotionSample } from './angles'

// Deterministic synthetic pose sequence for the chart when no camera or video
// decoder is available. Nothing in this test trace is a movement instruction.
export function sampleTrace(): MotionSample[] {
  const tracker = new MotionTracker()
  const samples: MotionSample[] = []
  let angle = 0
  let previousYaw = 14, previousPitch = 0
  for (let timestampMs = 0; timestampMs <= 10_000; timestampMs += 100) {
    const fast = (timestampMs >= 2_200 && timestampMs <= 2_900) ||
      (timestampMs >= 6_400 && timestampMs <= 9_200)
    if (timestampMs) angle += fast ? 0.4 : 0.025
    const yaw = 14 * Math.cos(angle), pitch = 14 * Math.sin(angle)

    // Invert the filter for this known path so both the short and sustained
    // intervals are repeatable. Run the resulting matrices through the real tracker.
    const y = (previousYaw + (yaw - previousYaw) / POSE_ALPHA) * Math.PI / 180
    const x = (previousPitch + (pitch - previousPitch) / POSE_ALPHA) * Math.PI / 180
    previousYaw = yaw
    previousPitch = pitch
    const cy = Math.cos(y), sy = Math.sin(y), cx = Math.cos(x), sx = Math.sin(x)
    const sample = tracker.measure({
      rows: 4, columns: 4,
      data: [cy, 0, -sy, 0, sy * sx, cx, cy * sx, 0, sy * cx, -sx, cy * cx, 0, 0, 0, 0, 1],
    }, timestampMs)
    if (sample) samples.push(sample)
  }
  return samples
}
