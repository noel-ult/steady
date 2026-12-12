import { MAX_FRAME_GAP_MS, wrap, type MotionSample } from './angles'

export type MovementAxis = 'horizontal' | 'vertical'

// Display noise filters, never targets for the person or measures of balance.
const VISIBLE_DEG = 4
const VISIBLE_FRAME_SHIFT = 0.04
const RECENT_MS = 1_000

// Translation can move the face in the frame even when yaw and pitch stay the
// same. Camera motion also affects it. Only the center is needed here.
export function faceCenter(landmarks?: readonly { x: number, y: number }[]) {
  if (landmarks?.length !== 478) return
  let x = 0, y = 0
  for (const point of landmarks) {
    x += point.x
    y += point.y
  }
  x /= landmarks.length
  y /= landmarks.length
  if (x >= 0 && x <= 1 && y >= 0 && y <= 1) return { faceCenterX: x, faceCenterY: y }
}

export class StandingObserver {
  private lastTime = -Infinity
  private movingUntil = -Infinity
  private yaw = 0
  private pitch = 0
  private center?: { x: number, y: number }

  interrupt() {
    this.lastTime = this.movingUntil = -Infinity
    this.yaw = this.pitch = 0
    this.center = undefined
  }

  private shifted(x?: number, y?: number) {
    if (x === undefined || y === undefined || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) {
      this.center = undefined
      return false
    }
    const shifted = !!this.center && Math.hypot(x - this.center.x, y - this.center.y) >= VISIBLE_FRAME_SHIFT
    if (!this.center || shifted) this.center = { x, y }
    return shifted
  }

  measure(sample: MotionSample) {
    const { timestampMs: now, smoothedYawDeg: yaw, smoothedPitchDeg: pitch } = sample
    if (![now, yaw, pitch].every(Number.isFinite) || now <= this.lastTime) {
      this.interrupt()
      return { moving: false }
    }
    if (now - this.lastTime > MAX_FRAME_GAP_MS) {
      this.interrupt()
      this.yaw = yaw
      this.pitch = pitch
    }
    this.lastTime = now

    // Compare displacements, not frame speeds, so slower motion can register.
    const dx = wrap(yaw - this.yaw)
    const dy = pitch - this.pitch
    const shifted = this.shifted(sample.faceCenterX, sample.faceCenterY)
    if (shifted || Math.hypot(dx, dy) >= VISIBLE_DEG) {
      this.yaw = yaw
      this.pitch = pitch
      this.movingUntil = now + RECENT_MS
    }
    return { moving: now < this.movingUntil }
  }
}
