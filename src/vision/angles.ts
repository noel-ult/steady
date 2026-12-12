export interface MotionSample {
  timestampMs: number
  yawDeg: number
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
const FILTER_TAU_MS = 150
const DEG_PER_RAD = 180 / Math.PI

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
  private filtered: number | undefined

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
    if (!prev || !current || dt > MAX_FRAME_GAP_MS) {
      this.filtered = undefined
      return null
    }

    // The third normalized column is m[8..10]. Keep yaw signed while
    // reporting speed magnitudes, including across the -180°/180° boundary.
    const yawDeg = Math.atan2(current[6], current[8]) * DEG_PER_RAD
    const previousYaw = Math.atan2(prev[6], prev[8]) * DEG_PER_RAD
    const yawDelta = ((yawDeg - previousYaw + 540) % 360) - 180
    const yawSpeedDps = Math.abs(yawDelta) * 1000 / dt

    // trace(R_previousᵀ R_current) is the sum of entrywise products.
    let trace = 0
    for (let i = 0; i < 9; i++) trace += prev[i] * current[i]
    const cosine = Math.min(1, Math.max(-1, (trace - 1) / 2))
    const totalSpeedDps = Math.acos(cosine) * DEG_PER_RAD * 1000 / dt
    const alpha = 1 - Math.exp(-dt / FILTER_TAU_MS)
    const base = this.filtered ?? yawSpeedDps
    this.filtered = base + alpha * (yawSpeedDps - base)
    return { timestampMs, yawDeg, yawSpeedDps, totalSpeedDps, filteredSpeedDps: this.filtered }
  }
}
