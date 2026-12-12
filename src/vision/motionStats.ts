import { MAX_FRAME_GAP_MS, SWAY_WINDOW_MS, wrap, type MotionSample } from './angles'

export interface AxisStats {
  span: number
  meanSpeed: number
}

export interface MotionStatsSnapshot {
  observedMs: number
  samples: number
  yaw: AxisStats | null
  pitch: AxisStats | null
  roll: AxisStats | null
  meanSpeed: number | null
  peakSpeed: number | null
  mean3dSpeed: number | null
  meanSpread: number | null
}

// Frames arrive at different intervals. Weight each reading by the time
// since the preceding sample without retaining a trace of the session.
class TimeMean {
  ms = 0
  private value = 0

  add(value: number, dt: number) {
    this.ms += dt
    this.value += (value - this.value) * (dt / this.ms)
  }

  get mean() { return this.ms ? this.value : null }
}

class Axis {
  private previous?: number
  private position = 0
  private low = 0
  private high = 0
  private widest = 0
  private distance = 0
  private ms = 0

  constructor(private readonly circular: boolean) {}

  interrupt() {
    this.previous = undefined
    this.position = this.low = this.high = 0
  }

  observe(angle: number, dt: number) {
    if (this.previous !== undefined) {
      const change = angle - this.previous
      const step = this.circular ? wrap(change) : change
      this.position += step
      this.low = Math.min(this.low, this.position)
      this.high = Math.max(this.high, this.position)
      this.widest = Math.max(this.widest, this.high - this.low)
      this.distance += Math.abs(step)
      this.ms += dt
    }
    this.previous = angle
  }

  snapshot(): AxisStats | null {
    if (!this.ms) return null
    const meanSpeed = this.distance * 1000 / this.ms
    return Number.isFinite(meanSpeed) ? { span: this.widest, meanSpeed } : null
  }
}

function angleValid(value: number, limit: number) {
  return Number.isFinite(value) && Math.abs(value) <= limit
}

function rateValid(value: number) {
  return Number.isFinite(value) && value >= 0
}

// One accumulator per practice. Feed only live focus frames and interrupt
// on every break, even if the camera stays on during a rest.
export class MotionStats {
  private readonly yaw = new Axis(true)
  private readonly pitch = new Axis(false)
  private readonly roll = new Axis(true)
  private readonly speed = new TimeMean()
  private readonly rotation = new TimeMean()
  private readonly spread = new TimeMean()
  private peak = 0
  private samples = 0
  private lastTime = -Infinity
  private start?: number

  interrupt() {
    this.start = undefined
    this.yaw.interrupt()
    this.pitch.interrupt()
    this.roll.interrupt()
  }

  observe(sample: MotionSample) {
    const { timestampMs: now, smoothedYawDeg: yaw, smoothedPitchDeg: pitch, smoothedRollDeg: roll,
      filteredSpeedDps, totalSpeedDps, swayDeg } = sample
    // Keep the last accepted timestamp across breaks. Replayed frames
    // cannot add time already measured or connect two unrelated segments.
    if (!Number.isFinite(now) || now < 0 || now <= this.lastTime ||
        !angleValid(yaw, 180) || !angleValid(pitch, 90) ||
        !angleValid(sample.yawDeg, 180) || !angleValid(sample.pitchDeg, 90) ||
        !rateValid(filteredSpeedDps) || !rateValid(totalSpeedDps) ||
        !rateValid(sample.yawSpeedDps) || !rateValid(swayDeg)) {
      this.interrupt()
      return
    }
    const dt = now - this.lastTime
    if (dt > MAX_FRAME_GAP_MS) this.interrupt()
    this.lastTime = now
    this.samples++
    this.yaw.observe(yaw, dt)
    this.pitch.observe(pitch, dt)
    if (roll !== undefined && angleValid(roll, 180)) this.roll.observe(roll, dt)
    else this.roll.interrupt()

    // The seed's reported speeds refer to an interval outside this segment.
    if (this.start === undefined) {
      this.start = now
      return
    }
    this.speed.add(filteredSpeedDps, dt)
    this.rotation.add(totalSpeedDps, dt)
    this.peak = Math.max(this.peak, filteredSpeedDps)
    // The tracker's sliding window may still contain preview or rest poses.
    const eligibleMs = Math.min(dt, now - this.start - SWAY_WINDOW_MS)
    if (eligibleMs > 0) this.spread.add(swayDeg, eligibleMs)
  }

  snapshot(): MotionStatsSnapshot {
    return {
      observedMs: this.speed.ms, samples: this.samples,
      yaw: this.yaw.snapshot(), pitch: this.pitch.snapshot(), roll: this.roll.snapshot(),
      meanSpeed: this.speed.mean, peakSpeed: this.speed.ms ? this.peak : null,
      mean3dSpeed: this.rotation.mean, meanSpread: this.spread.mean,
    }
  }
}
