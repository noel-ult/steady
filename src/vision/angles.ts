export interface MotionSample {
  timestampMs: number
  yawDeg: number
  pitchDeg: number
  smoothedYawDeg: number
  smoothedPitchDeg: number
  faceCenterX?: number
  faceCenterY?: number
  swayDeg: number
  yawSpeedDps: number
  totalSpeedDps: number
  filteredSpeedDps: number
}

export interface FaceMatrix {
  rows: number
  columns: number
  data: ArrayLike<number>
}

export const MAX_FRAME_GAP_MS = 250
export const POSE_ALPHA = 0.25
const SWAY_WINDOW_MS = 600
const DEG_PER_RAD = 180 / Math.PI

export function wrap(deg: number) {
  return deg - 360 * Math.floor((deg + 180) / 360)
}

type Pose = { time: number, yaw: number, pitch: number }

// Spread around the recent mean, in degrees. A steady off-center pose has
// zero spread. Keep yaw unwrapped internally so crossing ±180° is continuous.
function spread(poses: Pose[]) {
  let x = 0, y = 0
  for (const p of poses) { x += p.yaw; y += p.pitch }
  x /= poses.length
  y /= poses.length
  let sum = 0
  for (const p of poses) sum += (p.yaw - x) ** 2 + (p.pitch - y) ** 2
  return Math.sqrt(sum / poses.length)
}

// MediaPipe supplies a column-major similarity transform. Translation and
// changes in face size must not count as head rotation.
function rotation(matrix: FaceMatrix | null | undefined): number[] | null {
  if (matrix?.rows !== 4 || matrix.columns !== 4 || matrix.data?.length !== 16) return null
  const m = matrix.data
  for (let i = 0; i < 16; i++) {
    if (!Number.isFinite(m[i])) return null
  }
  if (Math.max(Math.abs(m[3]), Math.abs(m[7]), Math.abs(m[11]), Math.abs(m[15] - 1)) > 1e-4) {
    return null
  }

  const axes: number[] = []
  for (const i of [0, 4, 8]) {
    const scale = Math.hypot(m[i], m[i + 1], m[i + 2])
    if (!Number.isFinite(scale) || scale < 1e-6) return null
    axes.push(m[i] / scale, m[i + 1] / scale, m[i + 2] / scale)
  }
  // A valid rotation has perpendicular, right-handed unit axes.
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = axes
  if (Math.hypot(zx, zz) < 1e-3) return null // Yaw is undefined when looking straight up or down.
  const determinant =
    xx * (yy * zz - yz * zy) + xy * (yz * zx - yx * zz) + xz * (yx * zy - yy * zx)
  return determinant > 0.9999 ? axes : null
}

export class MotionTracker {
  private lastTime = -Infinity
  private previous: number[] | null = null
  private window: Pose[] = []

  get tracking(): boolean {
    return this.previous !== null
  }

  measure(matrix: FaceMatrix | null | undefined, timestampMs: number): MotionSample | null {
    if (!Number.isFinite(timestampMs) || timestampMs <= this.lastTime) return null
    const dt = timestampMs - this.lastTime
    const prev = this.previous
    const current = rotation(matrix)
    this.lastTime = timestampMs
    this.previous = current
    if (!current) {
      this.window.length = 0
      return null
    }

    // R = Ry(yaw) Rx(pitch) Rz(roll). Its third column is independent of roll.
    const yawDeg = Math.atan2(current[6], current[8]) * DEG_PER_RAD
    const pitchDeg = Math.atan2(-current[7], Math.hypot(current[6], current[8])) * DEG_PER_RAD
    const last = this.window.at(-1)
    if (!prev || !last || dt > MAX_FRAME_GAP_MS) {
      this.window = [{ time: timestampMs, yaw: yawDeg, pitch: pitchDeg }]
      return null
    }

    const yaw = last.yaw + POSE_ALPHA * wrap(yawDeg - last.yaw)
    const pitch = last.pitch + POSE_ALPHA * (pitchDeg - last.pitch)
    this.window.push({ time: timestampMs, yaw, pitch })
    while (this.window.length > 32 || timestampMs - this.window[0].time > SWAY_WINDOW_MS) {
      this.window.shift()
    }
    const filteredSpeedDps = Math.hypot(yaw - last.yaw, pitch - last.pitch) * 1000 / dt
    const previousYaw = Math.atan2(prev[6], prev[8]) * DEG_PER_RAD
    const yawDelta = wrap(yawDeg - previousYaw)
    const yawSpeedDps = Math.abs(yawDelta) * 1000 / dt

    // trace(R_previousᵀ R_current) is the sum of entrywise products.
    let trace = 0
    for (let i = 0; i < 9; i++) trace += prev[i] * current[i]
    const cosine = Math.min(1, Math.max(-1, (trace - 1) / 2))
    const totalSpeedDps = Math.acos(cosine) * DEG_PER_RAD * 1000 / dt
    return {
      timestampMs, yawDeg, pitchDeg, smoothedYawDeg: wrap(yaw), smoothedPitchDeg: pitch,
      swayDeg: spread(this.window), yawSpeedDps, totalSpeedDps, filteredSpeedDps,
    }
  }
}
