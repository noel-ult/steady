import { MAX_FRAME_GAP_MS, wrap, type MotionSample } from './angles'

export interface LiveReading {
  trackedMs: number
  returns: number
  state: 'waiting' | 'visible' | 'moved' | 'returned'
  samples: number
}

// Display tolerances for camera noise. None of these is a goal for the user.
const REFERENCE = { radius: 2, ms: 180, frames: 3 }
const RETURN = { radius: 1, ms: 120, frames: 2 }
const AWAY_DEG = 5
const NEAR_DEG = 2
const FEEDBACK_MS = 1_200

type Pose = { yaw: number, pitch: number }

function offset(p: Pose, origin: Pose): Pose {
  return { yaw: wrap(p.yaw - origin.yaw), pitch: p.pitch - origin.pitch }
}

function distance(p: Pose) {
  return Math.hypot(p.yaw, p.pitch)
}

function dot(a: Pose, b: Pose) {
  return a.yaw * b.yaw + a.pitch * b.pitch
}

/** One session of camera-relative observations. No frames or history are retained. */
export class LiveMotion {
  private reading: LiveReading = { state: 'waiting', trackedMs: 0, samples: 0, returns: 0 }
  private lastTime = -Infinity
  private continuous = false
  private reference?: Pose
  private settling?: { pose: Pose, since: number, frames: number, sum: Pose }
  private departure?: Pose
  private returnedUntil = -Infinity

  snapshot(): LiveReading {
    return this.reading
  }

  interrupt(): void {
    this.continuous = false
    this.reference = this.settling = this.departure = undefined
    this.returnedUntil = -Infinity
    this.reading = { ...this.reading, state: 'waiting' }
  }

  observe(sample: MotionSample): LiveReading {
    const { timestampMs: now, smoothedYawDeg: yaw, smoothedPitchDeg: pitch, yawDeg, pitchDeg } = sample
    if (now <= this.lastTime || ![now, yaw, pitch, yawDeg, pitchDeg, sample.filteredSpeedDps,
      sample.swayDeg, sample.totalSpeedDps, sample.yawSpeedDps,
      sample.faceCenterX ?? 0, sample.faceCenterY ?? 0].every(Number.isFinite)) {
      this.interrupt()
      return this.snapshot()
    }
    // Preserve the timestamp watermark through interruptions so replayed
    // frames cannot double-count time. Only continuous intervals contribute.
    const dt = now - this.lastTime
    if (dt > MAX_FRAME_GAP_MS) this.interrupt()
    const state = this.update(now, { yaw, pitch }, { yaw: yawDeg, pitch: pitchDeg })
    this.reading = {
      state, samples: this.reading.samples + 1,
      trackedMs: this.reading.trackedMs + (this.continuous ? dt : 0),
      returns: this.reading.returns + Number(state === 'returned' && this.reading.state === 'moved'),
    }
    this.continuous = true
    this.lastTime = now
    return this.snapshot()
  }

  // Require a short cluster of observations. A raw pose far ahead of the
  // smoothed pose can indicate a sweep, even if the latter passes the origin.
  private settled(now: number, pose: Pose, raw: Pose, { radius, ms, frames }: typeof REFERENCE) {
    if (distance(offset(raw, pose)) > radius) {
      this.settling = undefined
      return
    }
    const first = this.settling
    const delta = first && offset(pose, first.pose)
    if (!first || !delta || distance(delta) > radius || distance(offset(raw, first.pose)) > radius) {
      this.settling = { pose, since: now, frames: 1, sum: { yaw: 0, pitch: 0 } }
      return
    }
    // Average offsets from the first pose so +179° and −179° stay close.
    first.sum.yaw += delta.yaw
    first.sum.pitch += delta.pitch
    first.frames++
    if (first.frames < frames || now - first.since < ms) return
    this.settling = undefined
    return {
      yaw: wrap(first.pose.yaw + first.sum.yaw / first.frames),
      pitch: first.pose.pitch + first.sum.pitch / first.frames,
    }
  }

  private update(now: number, pose: Pose, raw: Pose): LiveReading['state'] {
    if (!this.reference) {
      this.reference = this.settled(now, pose, raw, REFERENCE)
      return this.reference ? 'visible' : 'waiting'
    }
    const filtered = offset(pose, this.reference)
    const measured = offset(raw, this.reference)
    const radius = distance(filtered)
    if (this.reading.state === 'moved') {
      if (radius > NEAR_DEG || distance(measured) > NEAR_DEG) {
        this.settling = undefined
        return 'moved'
      }
      if (!this.settled(now, pose, raw, RETURN)) return 'moved'
      this.returnedUntil = now + FEEDBACK_MS
      return 'returned'
    }

    // Project the raw offset onto the filtered direction. Both must show
    // displacement in the same direction across consecutive observations.
    const away = radius >= AWAY_DEG && dot(measured, filtered) >= AWAY_DEG * radius
    if (away && this.departure && dot(this.departure, filtered) > 0) {
      this.departure = undefined
      return 'moved'
    }
    this.departure = away ? filtered : undefined
    return now < this.returnedUntil ? 'returned' : 'visible'
  }
}
