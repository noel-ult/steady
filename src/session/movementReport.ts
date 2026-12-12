import type { SessionSummary } from '../types'
import { MAX_FRAME_GAP_MS, PoseFilter, poseJump, type MotionSample } from '../vision/angles'
import { emptyObservations, observeCue, type ShiftObservations } from './shiftObservations'
import { MotionStats, type MotionStatsSnapshot } from '../vision/motionStats'
import type { MovementAxis } from '../vision/movement'
import { BLOCK_MS, FOCUS_MS } from './clock'
import type { Session } from './machine'
import { practiceDuration, skillInfo, type Skill } from './routine'

export type ReportSource = 'camera' | 'timer' | 'mixed'

export interface MovementRound {
  index: number
  skill?: Skill
  focusMs: number
  source: ReportSource
  observations?: ShiftObservations
  poseBreaks: number
  stats: MotionStatsSnapshot
  cycles: number
  slowerCueCount: number
  earlyRest: boolean
}

export interface MovementReport {
  // These describe the exercise at Start. A routine can switch each round.
  axis: MovementAxis
  twoTargets: boolean
  routine?: true
  summary: SessionSummary
  focusMs: number
  pauses: number
  losses: number
  earlyRests: number
  cameraUsed: boolean
  source: ReportSource
  poseBreaks: number
  stats: MotionStatsSnapshot
  rounds: MovementRound[]
}

export function isShiftRound(practice: MovementReport, round: MovementRound) {
  return round.skill ? skillInfo[round.skill].twoTargets : practice.twoTargets
}

// The reducer's cumulative counter spans different kinds of movement in a
// routine. Only a measured interval can contribute a count, including zero.
export function routineCounts(practice: MovementReport) {
  const counts: { returns?: number, shifts?: number } = {}
  for (const round of practice.rounds) {
    if (round.source === 'timer' || round.stats.observedMs <= 0) continue
    const key = isShiftRound(practice, round) ? 'shifts' : 'returns'
    counts[key] = (counts[key] ?? 0) + round.cycles
  }
  return counts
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
  poseBreaks = 0
  private camera = false
  private timer = false
  private observations?: ShiftObservations
  private restFrom?: number
  private excludedMs = 0

  constructor(readonly index: number, readonly skill?: Skill) {
    this.start = index * BLOCK_MS
    this.end = this.start + FOCUS_MS
  }

  sync(s: Session) {
    const guide = s.shift ?? s.turn
    if (s.phase === 'focus' && !s.paused && !s.earlyRest && guide?.cue !== 'restHead') {
      // A spoken check-in can continue the next round without the camera.
      // A camera still warming up belongs to the requested camera round.
      if (s.camera) this.camera = true
      else if (s.tracking === 'timed') this.timer = true
      if (s.twoTargets && s.camera && s.tracking === 'live') {
        this.observations ??= emptyObservations()
        observeCue(this.observations, s.shift)
      }
    }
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
      index: this.index, skill: this.skill,
      source: this.camera ? this.timer ? 'mixed' : 'camera' : 'timer',
      observations: this.observations, poseBreaks: this.poseBreaks,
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
  private previous?: MotionSample
  private readonly rounds: Round[] = []
  private paused = false
  private live = false
  private pauses = 0
  private losses = 0
  private cycles = 0
  private cues = 0
  private capture?: { from: number, until: number, round: Round }

  constructor(private readonly axis: MovementAxis, private readonly twoTargets: boolean) {}

  get roundMeasured() {
    return (this.rounds.at(-1)?.stats.snapshot().observedMs ?? 0) > 0
  }

  // A camera callback can interrupt capture before React commits its status.
  interrupt() {
    this.previous = undefined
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
    const inPlan = index >= (round?.index ?? 0) && s.elapsedMs < practiceDuration(s.routine)
    if (focus && !inPlan) return this.interrupt()
    if (focus && (!round || index > round.index)) {
      this.interrupt()
      this.live = false
      // Keep only exercises actually reached. A later stop or Help exit
      // must not add unstarted skills to the report.
      round = new Round(index, s.routine?.[index])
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
      this.previous = undefined
      this.filter.reset()
      this.stats.interrupt()
      capture.round.stats.interrupt()
      return
    }
    // Do not turn a one-frame pose jump into a peak or a wide span. Count
    // the broken interval and seed a new segment, preserving real off-axis
    // movement and wraparound through ±180 degrees.
    const roll = rollDeg !== undefined && Math.abs(rollDeg) <= 180 ? rollDeg : undefined
    if (poseJump(this.previous, sample)) {
      capture.round.poseBreaks++
      this.filter.reset()
      this.stats.interrupt()
      capture.round.stats.interrupt()
    }
    this.previous = sample
    this.latest = timestampMs
    const filtered = this.filter.update(timestampMs, yawDeg, pitchDeg, roll)
    const reading = { ...sample, ...filtered }
    this.stats.observe(reading)
    capture.round.stats.observe(reading)
  }

  finish(summary: SessionSummary): MovementReport {
    this.interrupt()
    const rounds = this.rounds.map(round => round.snapshot(summary.activeSeconds * 1000))
    const cameraUsed = rounds.some(r => r.source !== 'timer')
    const timed = rounds.some(r => r.source !== 'camera')
    return {
      summary, axis: this.axis, twoTargets: this.twoTargets, cameraUsed,
      routine: rounds[0]?.skill ? true : undefined,
      source: cameraUsed ? timed ? 'mixed' : 'camera' : 'timer',
      poseBreaks: rounds.reduce((n, r) => n + r.poseBreaks, 0),
      focusMs: rounds.reduce((sum, round) => sum + round.focusMs, 0),
      pauses: this.pauses, losses: this.losses, earlyRests: rounds.filter(round => round.earlyRest).length,
      rounds, stats: this.stats.snapshot(),
    }
  }
}
