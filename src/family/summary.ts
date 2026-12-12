import type { MotionSample } from '../vision/angles'

// Raw motion never leaves this bounded in-memory history. Only the panel reads it.
export class MotionHistory {
  private samples: MotionSample[] = []

  push(sample: MotionSample) {
    this.samples.push(sample)
    while (this.samples.length > 160 || sample.timestampMs - this.samples[0].timestampMs > 10_000) {
      this.samples.shift()
    }
  }

  clear() { this.samples = [] }
  snapshot() { return this.samples.slice() }
}

export function coveragePercent(activeSeconds: number, trackedSeconds: number) {
  return activeSeconds > 0 ? Math.min(100, Math.round(100 * trackedSeconds / activeSeconds)) : 0
}
