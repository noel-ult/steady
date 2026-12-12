import { poseJump, type MotionSample } from '../vision/angles'
import type { HeadPose } from '../vision/coachHead'
import { MotionStats, type MotionStatsSnapshot } from '../vision/motionStats'
import { ShiftDetector } from '../vision/shiftDetector'
import { beginShifts, guideShifts } from './shiftGuide'
import { emptyObservations, observeCue, type ShiftObservations } from './shiftObservations'

// This is a separate model observation. It never enters the person's
// session reducer, microphone/camera logic, history or practice journal.
export interface ExampleResult {
  stats: MotionStatsSnapshot
  focusMs: number
  observations: ShiftObservations
  shifts: number
}

export const EXAMPLE_MS = 18_000

function smooth(ms: number, start: number, duration: number) {
  const t = Math.max(0, Math.min(1, (ms - start) / duration))
  return t * t * (3 - 2 * t)
}

// Illustration for the 4 s / 5 s prompts. Only the yaw of the illustrated
// bust selects the input image. Neither scripted angle enters the detector.
export function trackedPose(ms: number): HeadPose {
  return {
    yaw: -15 * smooth(ms, 4600, 1050) + 30 * smooth(ms, 13_600, 1700),
    gazeYaw: -15 * smooth(ms, 500, 360) + 30 * smooth(ms, 9500, 400),
    pitch: 0,
  }
}

export class ExampleTracker {
  private guide = beginShifts(0)
  private detector = new ShiftDetector()
  private stats = new MotionStats()
  private observations = emptyObservations()
  private previous?: MotionSample
  private shifts = 0

  observe(ms: number, sample: MotionSample | null) {
    // The first frame seeds the rotation matrix. A missing result later
    // should offer a retry, never silently replace inference with sample data.
    if ((!sample && ms > 0) || (sample && sample.timestampMs !== ms)) throw Error('Missing model frame')
    if (sample && poseJump(this.previous, sample)) throw Error('Interrupted model tracking')
    this.previous = sample ?? undefined
    const next = guideShifts(this.guide, ms, true)
    if (next.cue === 'restHead' || ms >= EXAMPLE_MS) {
      const result: ExampleResult = {
        focusMs: ms, stats: this.stats.snapshot(), observations: this.observations, shifts: this.shifts,
      }
      if (!result.stats.observedMs) throw Error('No model readings')
      return { guide: next, shifts: this.shifts, result }
    }
    if (next.cue === 'leafEyes' && this.guide.cue !== next.cue) this.detector = new ShiftDetector()
    if (sample) {
      this.stats.observe(sample)
      const phase = next.cue.endsWith('Eyes') ? 'eyes' : 'head'
      const stage = this.detector.measure(sample, phase, next.since)
      if (stage === 'seen' && next.stage !== 'seen') this.shifts++
      this.guide = { ...next, stage, displacementDeg: this.detector.displacementDeg }
      observeCue(this.observations, this.guide)
    }
    return { guide: this.guide, shifts: this.shifts, result: undefined }
  }
}
