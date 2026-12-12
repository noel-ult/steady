import type { MotionSample } from '../vision/angles'
import type { MeshFrame } from '../vision/camera'
import type { BackgroundReading } from '../vision/adaptation'

// The preview reads the mesh and angles from one inference result. Only its
// subscribers repaint on a frame. Neither pixels nor old meshes are stored.
export class MotionHistory {
  private samples: MotionSample[] = []
  private background: BackgroundReading | null = null
  private listeners = new Set<() => void>()
  mesh: MeshFrame | null = null
  private mirror: { sample: MotionSample, mesh: MeshFrame } | null = null
  private mirrorListeners = new Set<() => void>()
  subscribeMirror = (notify: () => void) => {
    this.mirrorListeners.add(notify)
    return () => { this.mirrorListeners.delete(notify) }
  }
  getMirror = () => this.mirror
  clearMirror() {
    this.mesh = null
    if (!this.mirror) return
    this.mirror = null
    for (const notify of this.mirrorListeners) notify()
  }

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
    if (this.mesh) {
      this.mirror = { sample, mesh: this.mesh }
      for (const notify of this.mirrorListeners) notify()
    } else this.clearMirror()
  }

  clear() {
    this.samples = []
    this.clearMirror()
    this.updateBackground(null)
  }
  snapshot() { return this.samples.slice() }
  frameRate() {
    const end = this.latest()
    if (!end || this.samples.length < 2) return 0
    const duration = end.timestampMs - this.samples[0].timestampMs
    return duration > 0 ? Math.round((this.samples.length - 1) * 1000 / duration) : 0
  }
  latest() { return this.samples.at(-1) }
}

export function coveragePercent(activeSeconds: number, trackedSeconds: number) {
  return activeSeconds > 0 ? Math.min(100, Math.round(100 * trackedSeconds / activeSeconds)) : 0
}
