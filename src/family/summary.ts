import type { MotionSample } from '../vision/angles'
import type { MeshFrame } from '../vision/camera'
import type { BackgroundReading } from '../vision/adaptation'

// Only the latest mesh is held while the panel is open. Keep the main screen
// off the frame loop except for the optional background.
export class MotionHistory {
  private samples: MotionSample[] = []
  private background: BackgroundReading | null = null
  private listeners = new Set<() => void>()
  mesh: MeshFrame | null = null

  subscribe = (notify: () => void) => {
    this.listeners.add(notify)
    return () => { this.listeners.delete(notify) }
  }
  getBackground = () => this.background
  updateBackground(reading: BackgroundReading | null) {
    if (this.background === reading) return
    this.background = reading
    for (const notify of this.listeners) notify()
  }

  push(sample: MotionSample) {
    this.samples.push(sample)
    while (this.samples.length > 160 || sample.timestampMs - this.samples[0].timestampMs > 10_000) {
      this.samples.shift()
    }
  }

  clear() {
    this.samples = []
    this.mesh = null
    this.updateBackground(null)
  }
  snapshot() { return this.samples.slice() }
  latest() { return this.samples.at(-1) }
}

export function coveragePercent(activeSeconds: number, trackedSeconds: number) {
  return activeSeconds > 0 ? Math.min(100, Math.round(100 * trackedSeconds / activeSeconds)) : 0
}
