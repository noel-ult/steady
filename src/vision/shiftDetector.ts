import { MAX_FRAME_GAP_MS, wrap, type MotionSample } from './angles'

export type ShiftStage = 'settling' | 'ready' | 'moving' | 'seen'

// Camera noise and continuity filters only. Neither the displacement nor
// the duration is a target for the person. No movement speed is prescribed.
const START_MS = 500
const END_MS = 400
const MIN_FRAMES = 4
const STILL_SPAN_DEG = 2.5
const SHIFT_DEG = 4
const PITCH_DRIFT_DEG = 4
const DISCONTINUITY_DEG = 45

interface QuietWindow {
  since: number
  frames: number
  minYaw: number
  maxYaw: number
  minPitch: number
  maxPitch: number
}

// One observer per target. The phase is the displayed cue. A shift is a
// change between two observed head poses, with no inference about the eyes,
// the direction of the on-screen target or whether the person reached it.
export class ShiftDetector {
  private stage: ShiftStage = 'settling'
  private previous?: { time: number, yaw: number, raw: number }
  private quiet?: QuietWindow
  private start?: { yaw: number, pitch: number }
  private side = 0

  interrupt() {
    this.stage = 'settling'
    this.previous = this.quiet = this.start = undefined
    this.side = 0
  }

  measure(sample: MotionSample, phase: 'eyes' | 'head', cueStart = 0): ShiftStage {
    if (this.stage === 'seen') return 'seen'
    // Classify in-flight camera work by capture time. The last eyes-only
    // frame can arrive after the head prompt. Dropping it can make a real
    // 130 ms interval look like a 260 ms tracking loss on a slower device.
    if (cueStart > 0 && sample.timestampMs < cueStart) {
      if (phase === 'eyes') return this.stage
      phase = 'eyes'
    }
    const { timestampMs: time, yawDeg, pitchDeg, smoothedYawDeg, smoothedPitchDeg } = sample
    const previous = this.previous
    if (![time, yawDeg, pitchDeg, smoothedYawDeg, smoothedPitchDeg].every(Number.isFinite) ||
        time < 0 || Math.max(Math.abs(yawDeg), Math.abs(smoothedYawDeg)) > 180 ||
        Math.max(Math.abs(pitchDeg), Math.abs(smoothedPitchDeg)) >= 90 ||
        (previous && (time <= previous.time || time - previous.time > MAX_FRAME_GAP_MS))) {
      this.interrupt()
      return 'settling'
    }

    // Keep both estimates on the same continuous arc through ±180°.
    const yaw = previous ? previous.yaw + wrap(smoothedYawDeg - previous.yaw) : smoothedYawDeg
    const raw = yaw + wrap(yawDeg - yaw)
    if (previous && Math.max(Math.abs(yaw - previous.yaw), Math.abs(raw - previous.raw)) > DISCONTINUITY_DEG) {
      this.interrupt()
      return 'settling'
    }
    this.previous = { time, yaw, raw }

    if (phase === 'eyes') {
      // A late turn during the eyes cue invalidates even a previously
      // settled pose. No part of that turn can earn a head shift.
      if (this.side) this.quiet = undefined
      this.side = 0
      this.start = this.settle(sample, raw, yaw, START_MS)
      this.stage = this.start ? 'ready' : 'settling'
    } else if (this.start) {
      const x = raw - this.start.yaw, dx = yaw - this.start.yaw
      const cross = Math.max(Math.abs(pitchDeg - this.start.pitch), Math.abs(smoothedPitchDeg - this.start.pitch))
      const side = Math.sign(x)
      if (cross > PITCH_DRIFT_DEG || this.side * x <= -SHIFT_DEG || this.side * dx <= -SHIFT_DEG) {
        this.interrupt()
      } else if (Math.abs(x) < SHIFT_DEG || side * dx < SHIFT_DEG) {
        // A spike, filter lag or brief excursion back to the start cannot
        // contribute to a later endpoint.
        this.quiet = undefined
        this.side = 0
        this.stage = 'ready'
      } else {
        if (this.side === 0) this.quiet = undefined
        this.stage = this.side === side ? 'moving' : 'ready'
        this.side = side
        if (this.settle(sample, raw, yaw, END_MS)) this.stage = 'seen'
      }
    }
    return this.stage
  }

  // Bound the full span over the window, including raw and filtered poses.
  // A sequence of small adjacent changes can still add up to a large drift.
  private settle(sample: MotionSample, raw: number, yaw: number, duration: number) {
    const { pitchDeg, smoothedPitchDeg, timestampMs } = sample
    const minYaw = Math.min(raw, yaw), maxYaw = Math.max(raw, yaw)
    const minPitch = Math.min(pitchDeg, smoothedPitchDeg), maxPitch = Math.max(pitchDeg, smoothedPitchDeg)
    if (maxYaw - minYaw > STILL_SPAN_DEG || maxPitch - minPitch > STILL_SPAN_DEG) {
      this.quiet = undefined
      return
    }
    const q = this.quiet
    if (!q || Math.max(q.maxYaw, maxYaw) - Math.min(q.minYaw, minYaw) > STILL_SPAN_DEG ||
        Math.max(q.maxPitch, maxPitch) - Math.min(q.minPitch, minPitch) > STILL_SPAN_DEG) {
      this.quiet = { since: timestampMs, frames: 1, minYaw, maxYaw, minPitch, maxPitch }
      return
    }
    q.minYaw = Math.min(q.minYaw, minYaw)
    q.maxYaw = Math.max(q.maxYaw, maxYaw)
    q.minPitch = Math.min(q.minPitch, minPitch)
    q.maxPitch = Math.max(q.maxPitch, maxPitch)
    q.frames++
    if (q.frames >= MIN_FRAMES && timestampMs - q.since >= duration) {
      return { yaw: (q.minYaw + q.maxYaw) / 2, pitch: (q.minPitch + q.maxPitch) / 2 }
    }
  }
}
