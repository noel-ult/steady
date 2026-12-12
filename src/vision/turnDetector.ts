import { MAX_FRAME_GAP_MS, poseJump, STILL_SPAN_DEG, wrap, type MotionSample } from './angles'
import type { MovementAxis } from './movement'

export interface TurnReading {
  stage: 'settling' | 'ready' | 'away' | 'alternate'
  cycles: number
  pairs: number
}

// Camera noise filters, not prescribed angles, speeds or evidence of fixation.
// Separate departure and return bands prevent chatter near a boundary.
const SETTLE_MS = 500
const MIN_FRAMES = 4
const DEPART_DEG = 5
const RETURN_DEG = 2
const CROSS_AXIS_DEG = 4

interface QuietWindow {
  since: number
  frames: number
  minYaw: number
  maxYaw: number
  minPitch: number
  maxPitch: number
}

// One instance per practice session and selected axis. The stage describes
// the last confirmed observation, not an instruction to move farther.
export class TurnDetector {
  private stage: TurnReading['stage'] = 'settling'
  private cycles = 0
  private pairs = 0
  private lastTime = -Infinity
  private previous?: MotionSample
  private yaw = 0
  private quiet?: QuietWindow
  private anchor?: { yaw: number, pitch: number }
  private side = 0
  private near = false
  private unpaired = 0

  constructor(private readonly axis: MovementAxis) {}

  // A new session can start in a different position. Within a session a
  // missed frame or an ambiguous turn must never turn a peak into centre.
  interrupt(keepAnchor = false) {
    this.stage = 'settling'
    this.lastTime = -Infinity
    this.previous = undefined
    this.quiet = undefined
    if (!keepAnchor) this.anchor = undefined
    this.yaw = this.anchor?.yaw ?? 0
    this.side = this.unpaired = 0
    this.near = false
  }

  measure(sample: MotionSample): TurnReading {
    const { timestampMs: now, yawDeg, pitchDeg, smoothedYawDeg, smoothedPitchDeg } = sample
    if (![now, yawDeg, pitchDeg, smoothedYawDeg, smoothedPitchDeg].every(Number.isFinite) ||
        now < 0 || now <= this.lastTime || Math.max(Math.abs(yawDeg), Math.abs(smoothedYawDeg)) > 180 ||
        Math.max(Math.abs(pitchDeg), Math.abs(smoothedPitchDeg)) > 90) {
      this.interrupt(true)
    } else {
      if (now - this.lastTime > MAX_FRAME_GAP_MS || poseJump(this.previous, sample)) this.interrupt(true)
      this.lastTime = now
      this.previous = sample
      // Keep the filtered trajectory continuous across ±180° and compare
      // the raw pose on its nearest arc, including during calibration.
      this.yaw += wrap(smoothedYawDeg - this.yaw)
      const rawYaw = this.yaw + wrap(yawDeg - this.yaw)
      if (!this.anchor || this.stage === 'settling') {
        this.settle(rawYaw, pitchDeg, smoothedPitchDeg)
      } else {
        const { yaw, pitch } = this.anchor
        const x = rawYaw - yaw, dx = this.yaw - yaw
        const y = pitchDeg - pitch, dy = smoothedPitchDeg - pitch
        if (this.axis === 'horizontal') this.observe(x, dx, Math.max(Math.abs(y), Math.abs(dy)))
        else this.observe(y, dy, Math.max(Math.abs(x), Math.abs(dx)))
      }
    }
    return { stage: this.stage, cycles: this.cycles, pairs: this.pairs }
  }

  private settle(rawYaw: number, rawPitch: number, pitch: number) {
    // Both pose estimates must fit one quiet window. Comparing only adjacent
    // frames could mistake a continuous slow turn for a stable reference.
    const minYaw = Math.min(rawYaw, this.yaw), maxYaw = Math.max(rawYaw, this.yaw)
    const minPitch = Math.min(rawPitch, pitch), maxPitch = Math.max(rawPitch, pitch)
    // Reacquisition needs a quiet window *at the original centre*. The
    // anchor itself never moves, even on repeated small tracking gaps.
    const anchor = this.anchor
    const outside = anchor && Math.max(maxYaw - anchor.yaw, anchor.yaw - minYaw,
      maxPitch - anchor.pitch, anchor.pitch - minPitch) > RETURN_DEG
    if (outside || maxYaw - minYaw > STILL_SPAN_DEG || maxPitch - minPitch > STILL_SPAN_DEG) {
      this.quiet = undefined
      return
    }
    const quiet = this.quiet
    if (!quiet || Math.max(quiet.maxYaw, maxYaw) - Math.min(quiet.minYaw, minYaw) > STILL_SPAN_DEG ||
        Math.max(quiet.maxPitch, maxPitch) - Math.min(quiet.minPitch, minPitch) > STILL_SPAN_DEG) {
      this.quiet = { since: this.lastTime, frames: 1, minYaw, maxYaw, minPitch, maxPitch }
      return
    }
    quiet.minYaw = Math.min(quiet.minYaw, minYaw)
    quiet.maxYaw = Math.max(quiet.maxYaw, maxYaw)
    quiet.minPitch = Math.min(quiet.minPitch, minPitch)
    quiet.maxPitch = Math.max(quiet.maxPitch, maxPitch)
    quiet.frames++
    if (quiet.frames >= MIN_FRAMES && this.lastTime - quiet.since >= SETTLE_MS) {
      this.anchor ??= { yaw: (quiet.minYaw + quiet.maxYaw) / 2, pitch: (quiet.minPitch + quiet.maxPitch) / 2 }
      this.quiet = undefined
      this.stage = 'ready'
    }
  }

  private observe(raw: number, filtered: number, cross: number) {
    // A sign change alone does not mean a return was observed. Abandon an
    // ambiguous excursion rather than inferring motion between samples.
    if (cross > CROSS_AXIS_DEG || this.side * raw < -RETURN_DEG || this.side * filtered < -RETURN_DEG) {
      this.interrupt(true)
      return
    }
    if (this.stage !== 'away') {
      // One bad raw pose can leave the filter displaced for several frames.
      // Require agreement on the same side in two consecutive frames.
      const sign = Math.sign(filtered)
      const side = Math.abs(filtered) >= DEPART_DEG && sign * raw >= DEPART_DEG ? sign : 0
      if (side && side === this.side) this.stage = 'away'
      this.side = side
      return
    }
    const near = Math.max(Math.abs(raw), Math.abs(filtered), cross) <= RETURN_DEG
    if (near && this.near) {
      this.cycles++
      if (this.unpaired === -this.side) {
        this.pairs++
        this.unpaired = 0
      } else this.unpaired = this.side
      this.stage = 'alternate'
      this.side = 0
    }
    this.near = near && this.stage === 'away'
  }
}
