import type { SessionSummary } from '../types'
import { MAX_FRAME_GAP_MS, PoseFilter, type MotionSample } from '../vision/angles'
import { MotionStats, type MotionStatsSnapshot } from '../vision/motionStats'
import type { MovementAxis } from '../vision/movement'
import { BLOCK_MS, FOCUS_MS, PRACTICE_MS } from './clock'
import type { Session } from './machine'

export interface MovementRound {
  index: number
  focusMs: number
  stats: MotionStatsSnapshot
  cycles: number
  slowerCueCount: number
  earlyRest: boolean
}

export interface MovementReport {
  axis: MovementAxis
  twoTargets: boolean
  summary: SessionSummary
  focusMs: number
  pauses: number
  losses: number
  earlyRests: number
  cameraUsed: boolean
  stats: MotionStatsSnapshot
  rounds: MovementRound[]
}

// Use the reducer's elapsed clock. It already excludes pauses and waiting
// for an answer. An instruction to rest can also occur inside a focus block.
class Round {
  readonly stats = new MotionStats()
  readonly start: number
  readonly end: number
  cycles = 0
  slowerCueCount = 0
  earlyRest = false
  private restFrom?: number
  private excludedMs = 0

  constructor(readonly index: number) {
    this.start = index * BLOCK_MS
    this.end = this.start + FOCUS_MS
  }

  sync(s: Session) {
    const guide = s.shift ?? s.turn
    if (s.earlyRest) {
      this.earlyRest = true
      this.restFrom ??= s.elapsedMs
    } else if (s.phase === 'focus' && !s.paused) {
      if (guide?.cue === 'restHead') {
        this.restFrom ??= guide.since
      } else if (this.restFrom !== undefined) {
        // A brief interruption may recover with a fresh centre prompt.
        this.excludedMs += Math.max(0, Math.min(this.end, guide?.since ?? s.elapsedMs) - this.restFrom)
        this.restFrom = undefined
      }
    }
  }

  snapshot(elapsedMs: number): MovementRound {
    const until = Math.min(this.end, this.restFrom ?? this.end, elapsedMs)
    return {
      index: this.index,
      focusMs: Math.max(0, until - this.start - this.excludedMs),
      cycles: this.cycles, slowerCueCount: this.slowerCueCount, earlyRest: this.earlyRest,
      stats: this.stats.snapshot(),
    }
  }
}

// One instance for each started practice. At most four round accumulators
// plus the session total. No images, answer history or samples enter the report.
export class MovementRecorder {
  private readonly stats = new MotionStats()
  private readonly filter = new PoseFilter()
  private latest = -Infinity
  private readonly rounds: Round[] = []
  private paused = false
  private live = false
  private cameraUsed = false
  private pauses = 0
  private losses = 0
  private cycles = 0
  private cues = 0
  private capture?: { from: number, until: number, round: Round }

  constructor(private readonly axis: MovementAxis, private readonly twoTargets: boolean) {}

  // A camera callback can interrupt capture before React commits its status.
  interrupt() {
    this.filter.reset()
    this.stats.interrupt()
    this.capture?.round.stats.interrupt()
    this.capture = undefined
  }

  sync(s: Session) {
    const focus = s.phase === 'focus'
    if (s.demo || (!focus && s.phase !== 'rest' && s.phase !== 'clarity')) {
      this.interrupt()
      this.live = false
      return
    }
    // A check-in at 30s belongs to the first round. A new round is
    // created only after a deliberate continuation returns to focus.
    let round = this.rounds.at(-1)
    const index = Math.floor(s.elapsedMs / BLOCK_MS)
    if (focus && (!round || index > round.index) && index >= 0 && index < PRACTICE_MS / BLOCK_MS) {
      this.interrupt()
      this.live = false
      round = new Round(index)
      this.rounds.push(round)
    }
    if (!round) return
    round.sync(s)
    // The reducer accepts counts only up to the focus deadline. Use those
    // confirmed cumulative totals instead of a second detector in the report.
    round.cycles += Math.max(0, s.cycles - this.cycles)
    round.slowerCueCount += Math.max(0, s.cueCount - this.cues)
    this.cycles = Math.max(this.cycles, s.cycles)
    this.cues = Math.max(this.cues, s.cueCount)
    if (s.paused && !this.paused) this.pauses++
    this.paused = s.paused

    const guide = s.shift ?? s.turn
    if (this.live && focus && (s.tracking === 'lost' || s.tracking === 'timed') &&
        (guide?.since ?? s.elapsedMs) < round.end) this.losses++
    this.live = focus && !s.paused && !s.earlyRest && guide?.cue !== 'restHead' &&
      s.tracking === 'live' && s.camera
    if (!this.live || s.originMs === null || round.index !== index) return this.interrupt()
    this.cameraUsed = true

    // Frame times and the origin are in the page's monotonic clock domain.
    // Reject pending preview frames, frames from a previous capture and
    // frames taken after the next rest boundary even if a tick is late.
    const elapsed = Math.max(s.elapsedMs, guide?.since ?? 0)
    const from = Math.max(this.capture?.from ?? s.originMs + elapsed, s.liveSinceMs ?? 0,
      s.originMs + elapsed - MAX_FRAME_GAP_MS)
    this.capture = { from, until: s.originMs + round.end, round }
  }

  observe(sample: MotionSample) {
    const capture = this.capture
    if (!capture || sample.timestampMs < capture.from || sample.timestampMs >= capture.until) return
    const { timestampMs, yawDeg, pitchDeg, rollDeg } = sample
    if (!Number.isFinite(timestampMs) || timestampMs <= this.latest ||
        !(Math.abs(yawDeg) <= 180 && Math.abs(pitchDeg) <= 90) ||
        !(Number.isFinite(sample.totalSpeedDps) && sample.totalSpeedDps >= 0) ||
        !(Number.isFinite(sample.yawSpeedDps) && sample.yawSpeedDps >= 0)) {
      this.filter.reset()
      this.stats.interrupt()
      capture.round.stats.interrupt()
      return
    }
    this.latest = timestampMs
    const filtered = this.filter.update(timestampMs, yawDeg, pitchDeg,
      rollDeg !== undefined && Math.abs(rollDeg) <= 180 ? rollDeg : undefined)
    const reading = { ...sample, ...filtered }
    this.stats.observe(reading)
    capture.round.stats.observe(reading)
  }

  finish(summary: SessionSummary): MovementReport {
    this.interrupt()
    const rounds = this.rounds.map(round => round.snapshot(summary.activeSeconds * 1000))
    return {
      summary, axis: this.axis, twoTargets: this.twoTargets, cameraUsed: this.cameraUsed,
      focusMs: rounds.reduce((sum, round) => sum + round.focusMs, 0),
      pauses: this.pauses, losses: this.losses, earlyRests: rounds.filter(round => round.earlyRest).length,
      rounds, stats: this.stats.snapshot(),
    }
  }
}
