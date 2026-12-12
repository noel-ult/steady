import { MAX_FRAME_GAP_MS, type MotionSample } from '../vision/angles'

// Demonstration parameters only. No individualized medical speed is inferred.
export const DEMO_THRESHOLD = 45
export const SLOWER_DISPLAY_MS = 2_000

export function createPacer() {
  let highSince: number | undefined
  let lowSince: number | undefined
  let previous = -Infinity
  let lastCue = -Infinity
  let armed = true

  return (sample: MotionSample | null): 'slower' | 'earlyRest' | null => {
    // An interruption breaks a run of motion. It cannot rearm or shorten a cue's cooldown.
    if (!sample) {
      highSince = lowSince = undefined
      return null
    }
    const { timestampMs: now, filteredSpeedDps: speed } = sample
    if (now <= previous || !Number.isFinite(now)) return null
    if (now - previous > MAX_FRAME_GAP_MS || !Number.isFinite(speed)) {
      highSince = lowSince = undefined
      if (!Number.isFinite(speed)) return null
    }
    previous = now
    if (speed > DEMO_THRESHOLD) {
      lowSince = undefined
      highSince ??= now
      if (now - highSince >= 2_000) return 'earlyRest'
      if (armed && now - highSince >= 300 && now - lastCue >= 5_000) {
        lastCue = now
        armed = false
        return 'slower'
      }
    } else {
      highSince = undefined
      if (speed < 0.8 * DEMO_THRESHOLD) {
        lowSince ??= now
        if (now - lowSince >= 500) armed = true
      } else {
        lowSince = undefined
      }
    }
    return null
  }
}
