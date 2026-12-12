import { MAX_FRAME_GAP_MS, wrap, type MotionSample } from './angles'

export type MovementAxis = 'horizontal' | 'vertical'

// Display noise filters, never targets for the person or measures of balance.
const DEPART_DEG = 5
const RETURN_DEG = 2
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

export class MovementObserver {
  private cycles = 0
  private lastTime = -Infinity
  private movingUntil = -Infinity
  private yaw = 0
  private pitch = 0
  private center?: { x: number, y: number }
  private previousAngle = 0
  private offset = 0
  private departure = 0
  private candidate = 0

  constructor(private readonly axis: MovementAxis | 'standing') {}

  // Keep the total, discarding any partial turn and starting pose on a break.
  interrupt() {
    this.lastTime = this.movingUntil = -Infinity
    this.yaw = this.pitch = this.previousAngle = this.offset = 0
    this.departure = this.candidate = 0
    this.center = undefined
  }

  private count(offset: number, rawOffset: number) {
    // A single bad pose can keep the smoothed angle high for multiple frames.
    // Require both raw and smoothed angles on the same side for two frames.
    const sign = Math.sign(offset)
    const side = Math.abs(offset) >= DEPART_DEG && sign * rawOffset >= DEPART_DEG ? sign : 0
    // Returning near the start or crossing it counts once, in either direction.
    if (this.departure && this.departure * offset <= RETURN_DEG) {
      this.cycles++
      this.departure = 0
    }
    if (!this.departure && side && side === this.candidate) this.departure = side
    this.candidate = side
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
      return { cycles: this.cycles, moving: false }
    }
    const angle = this.axis === 'vertical' ? pitch : yaw
    if (now - this.lastTime > MAX_FRAME_GAP_MS) {
      this.interrupt()
      this.previousAngle = angle
      this.yaw = yaw
      this.pitch = pitch
    }
    this.lastTime = now

    // Compare displacements, not frame speeds, so slower motion can register.
    const dx = this.axis === 'vertical' ? 0 : wrap(yaw - this.yaw)
    const dy = this.axis === 'horizontal' ? 0 : pitch - this.pitch
    const shifted = this.axis === 'standing' && this.shifted(sample.faceCenterX, sample.faceCenterY)
    if (shifted || Math.hypot(dx, dy) >= VISIBLE_DEG) {
      this.yaw = yaw
      this.pitch = pitch
      this.movingUntil = now + RECENT_MS
    }
    if (this.axis !== 'standing') {
      // Integrate the short arcs so crossing ±180° cannot look like a return.
      this.offset += wrap(angle - this.previousAngle)
      this.previousAngle = angle
      // Put the raw angle on the same unwrapped arc as the smoothed angle.
      const raw = this.axis === 'vertical' ? sample.pitchDeg : sample.yawDeg
      this.count(this.offset, this.offset + wrap(raw - angle))
    }
    return { cycles: this.cycles, moving: now < this.movingUntil }
  }
}
