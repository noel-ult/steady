import { MAX_FRAME_GAP_MS, type MotionSample } from './angles'

// Display tuning only. This signal includes camera movement and tracking noise.
// It cannot tell us about fixation, balance, symptoms or cognitive load.
const START_BASELINE = 2.5
const CALM_MS = 1_500
const FADE_IN_MS = 2_000
const LEARNING_MS = 12_000
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))

export function movementSignal(speedDps: number, swayDeg: number, baseline: number) {
  const low = Math.max(3, 2 * baseline)
  const high = Math.max(8, 4 * baseline)
  // Compare a velocity with recent position spread scaled into the same units.
  const movement = Math.max(speedDps, 4 * swayDeg)
  const score = clamp((movement - low) / (high - low))
  const limit = 1 - score * score * (3 - 2 * score)
  return { movement, score, limit, low, high }
}

export type BackgroundState = 'hidden' | 'settling' | 'visible' | 'reduced'
export interface BackgroundReading {
  state: BackgroundState
  opacity: number
  score: number
  baseline: number
  high: number
}

export class BackgroundFilter {
  private baseline: number
  private lastMs: number | undefined
  private calmMs = 0
  private learningMs = 0
  private opacity = 0
  private exposed = false
  reductions = 0

  constructor(saved: number | null = null) {
    this.baseline = saved !== null && Number.isFinite(saved) ? clamp(saved, 0.5, 6) : START_BASELINE
  }

  get learnedBaseline() {
    return this.learningMs >= CALM_MS ? this.baseline : null
  }

  // A pause, a rest or a missing face always clears the periphery. Preserve
  // session totals and the quiet observations already learned.
  interrupt() {
    this.lastMs = undefined
    this.calmMs = 0
    this.opacity = 0
    this.exposed = false
  }

  measure(sample: Pick<MotionSample, 'timestampMs' | 'filteredSpeedDps' | 'swayDeg'>, enabled: boolean): BackgroundReading {
    const { timestampMs, filteredSpeedDps, swayDeg } = sample
    const delta = timestampMs - (this.lastMs ?? timestampMs)
    if (![timestampMs, filteredSpeedDps, swayDeg].every(Number.isFinite) ||
        filteredSpeedDps < 0 || swayDeg < 0 || (delta <= 0 && this.lastMs !== undefined)) {
      this.interrupt()
      return { state: 'hidden', opacity: 0, score: 0, baseline: this.baseline, high: Math.max(8, this.baseline * 4) }
    }
    if (delta > MAX_FRAME_GAP_MS) this.interrupt()
    const dt = this.lastMs === undefined ? 0 : delta
    this.lastMs = timestampMs

    const { score, limit, movement, high } = movementSignal(filteredSpeedDps, swayDeg, this.baseline)
    if (score === 0) {
      this.calmMs += dt
      // Only learn during a continuous quiet spell. Never raise sensitivity
      // thresholds in response to a large movement.
      if (this.calmMs >= CALM_MS) {
        this.learningMs += dt
        const rate = 1 - Math.exp(-dt / LEARNING_MS)
        this.baseline = clamp(this.baseline + rate * (movement - this.baseline), 0.5, 6)
      }
    } else {
      this.calmMs = 0
    }

    if (!enabled) {
      this.opacity = 0
      this.exposed = false
    } else {
      // Lower the target on this frame. CSS handles the brief visual fade.
      this.opacity = Math.min(this.opacity, limit)
      if (this.calmMs >= CALM_MS) {
        this.opacity = Math.min(1, this.opacity + dt / FADE_IN_MS)
        if (this.opacity >= 0.2) this.exposed = true
      }
      if (this.exposed && score >= 0.8) {
        this.reductions++
        this.exposed = false
      }
    }
    const state = !enabled ? 'hidden' : score > 0 ? 'reduced' : this.opacity === 0 ? 'settling' : 'visible'
    return { state, opacity: this.opacity, score, baseline: this.baseline, high }
  }
}
