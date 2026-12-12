import { DISCONTINUITY_DEG, MAX_FRAME_GAP_MS, poseJump, STILL_SPAN_DEG, wrap, type MotionSample } from './angles'
import type { MovementAxis } from './movement'

export type ShiftStage = 'settling' | 'ready' | 'moving' | 'seen'

// Camera noise and continuity filters only. Neither the displacement nor
// the duration is a target for the person. No movement speed is prescribed.
const START_MS = 500
const END_MS = 400
const MIN_FRAMES = 4
const SHIFT_DEG = 4
const CROSS_AXIS_DEG = 4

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
  private previous?: { sample: MotionSample, yaw: number }
  private quiet?: QuietWindow
  private start?: { yaw: number, pitch: number }
  private side = 0
  private change?: number

  constructor(private readonly axis: MovementAxis = 'horizontal') {}

  // Only the two settled window centres contribute, never a peak along the way.
  get displacementDeg() { return this.change }

  interrupt() {
    this.stage = 'settling'
    this.previous = this.quiet = this.start = undefined
    this.change = undefined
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
        (previous && (time <= previous.sample.timestampMs || time - previous.sample.timestampMs > MAX_FRAME_GAP_MS))) {
      this.interrupt()
      return 'settling'
    }

    // Keep both estimates on the same continuous arc through ±180°.
    const yaw = previous ? previous.yaw + wrap(smoothedYawDeg - previous.yaw) : smoothedYawDeg
    const rawYaw = yaw + wrap(yawDeg - yaw)
    if (previous && (Math.abs(yaw - previous.yaw) > DISCONTINUITY_DEG ||
        Math.abs(smoothedPitchDeg - previous.sample.smoothedPitchDeg) > DISCONTINUITY_DEG ||
        poseJump(previous.sample, sample))) {
      this.interrupt()
      return 'settling'
    }
    this.previous = { sample, yaw }

    if (phase === 'eyes') {
      // A late turn during the eyes cue invalidates even a previously
      // settled pose. No part of that turn can earn a head shift.
      if (this.side) this.quiet = undefined
      this.side = 0
      this.start = this.settle(sample, rawYaw, yaw, START_MS)
      this.stage = this.start ? 'ready' : 'settling'
    } else if (this.start) {
      const vertical = this.axis === 'vertical'
      const x = rawYaw - this.start.yaw, dx = yaw - this.start.yaw
      const y = pitchDeg - this.start.pitch, dy = smoothedPitchDeg - this.start.pitch
      const raw = vertical ? y : x, filtered = vertical ? dy : dx
      const cross = vertical ? Math.max(Math.abs(x), Math.abs(dx)) : Math.max(Math.abs(y), Math.abs(dy))
      const side = Math.sign(raw)
      if (cross > CROSS_AXIS_DEG || this.side * raw <= -SHIFT_DEG || this.side * filtered <= -SHIFT_DEG) {
        this.interrupt()
      } else if (Math.abs(raw) < SHIFT_DEG || side * filtered < SHIFT_DEG) {
        // A spike, filter lag or brief excursion back to the start cannot
        // contribute to a later endpoint.
        this.quiet = undefined
        this.side = 0
        this.stage = 'ready'
      } else {
        if (this.side === 0) this.quiet = undefined
        this.stage = this.side === side ? 'moving' : 'ready'
        this.side = side
        const end = this.settle(sample, rawYaw, yaw, END_MS)
        if (end) {
          this.change = Math.abs(vertical ? end.pitch - this.start.pitch : wrap(end.yaw - this.start.yaw))
          this.stage = 'seen'
        }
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
