import { MotionStats, type MotionStatsSnapshot } from '../vision/motionStats'
import { sampleTrace } from '../vision/sampleTrace'
import { STILL_SPAN_DEG } from '../vision/angles'
import { isShiftRound, routineCounts, type MovementReport } from './movementReport'
import { skillInfo } from './routine'
import type { ShiftObservation, ShiftObservations } from './shiftObservations'
import type { ExampleResult } from './trackedExample'

export const axes = ['yaw', 'pitch', 'roll'] as const

export interface ReportData {
  stats: MotionStatsSnapshot
  focusMs: number
  practice?: MovementReport
  example?: ExampleResult
}

export function reportData(practice?: MovementReport, example?: ExampleResult): ReportData {
  if (example) return { example, stats: example.stats, focusMs: example.focusMs }
  if (practice) return { practice, stats: practice.stats, focusMs: practice.focusMs }
  // Family can inspect the measurement pipeline without enabling the camera,
  // answering a safety check or creating a practice or journal entry.
  const demo = new MotionStats()
  for (const sample of sampleTrace()) demo.observe(sample)
  return { stats: demo.snapshot(), focusMs: 10_000 }
}

// The same 2.5° quiet range used in the movement detectors. Do not scale
// tiny fluctuations into a full-width bar or rank the direction of noise.
export function hasVisibleSpan(stats: MotionStatsSnapshot) {
  return axes.some(axis => (stats[axis]?.span ?? 0) > STILL_SPAN_DEG)
}

export function widestAxis(stats: MotionStatsSnapshot) {
  if (!hasVisibleSpan(stats)) return
  // Don't rank traces with missing axes or break ties invisible in the UI.
  const spans = axes.map(axis => stats[axis]?.span.toFixed(1)).map(Number)
  const largest = Math.max(...spans)
  if (!(largest > 0) || spans.indexOf(largest) !== spans.lastIndexOf(largest)) return
  return axes[spans.indexOf(largest)]
}

export function coverageText(observedMs: number, focusMs: number) {
  if (focusMs <= 0) return '—'
  const percent = 100 * observedMs / focusMs
  if (percent > 0 && percent < 1) return '<1%'
  if (percent < 100 && percent > 99) return '>99%'
  return Math.min(100, Math.round(percent)) + '%'
}

export function seconds(ms: number) {
  if (ms > 0 && ms < 100) return '<0.1'
  return (ms / 1000).toFixed(1)
}

export function reportCsv({ practice, example, stats, focusMs }: ReportData) {
  // The source is explicit even when the CSV is detached from its screen.
  // Only enumerated labels and numbers can appear in cells. Never export a
  // photo, answer, identifying string, frame timestamp or raw motion trace.
  const source = practice?.source ?? 'simulated'
  const dual = !!example || practice?.twoTargets
  const singleActivity = dual ? 'two_targets' : !practice ? 'sample' : 'one_target_' + practice.axis
  const columns = [
    'source', 'activity', 'period', 'focus_s', 'observed_s', 'unobserved_s', 'samples',
    ...axes.flatMap(axis => [axis + '_span_deg', axis + '_mean_deg_s']),
    'mean_yaw_pitch_deg_s', 'peak_yaw_pitch_deg_s', 'mean_raw_rotation_deg_s', 'mean_spread_deg',
    'returns_seen', 'shifts_seen', 'slower_cues', 'early_rests', 'pauses', 'tracking_losses',
    'pose_breaks', 'sun_prompt', 'sun_change_deg', 'leaf_prompt', 'leaf_change_deg',
  ]
  const value = (n?: number | null) => n == null ? '' : n.toFixed(3)
  function prompt(observation?: ShiftObservation) {
    if (!observation) return ['', '']
    if (observation.state === 'seen') return ['seen', value(observation.displacementDeg)]
    return [observation.state === 'notPrompted' ? 'not_prompted' : 'not_seen', '']
  }
  function row(period: string, focus: number, data: MotionStatsSnapshot,
    line: { source: string, activity: string, returns?: number, shifts?: number, cues?: number, rests?: number,
      poseBreaks?: number, observations?: ShiftObservations }) {
    const { source, activity, returns, shifts, cues, rests, poseBreaks, observations } = line
    return [
      source, activity, period, value(focus / 1000), value(data.observedMs / 1000),
      value(Math.max(0, focus - data.observedMs) / 1000), data.samples,
      ...axes.flatMap(axis => [value(data[axis]?.span), value(data[axis]?.meanSpeed)]),
      value(data.meanSpeed), value(data.peakSpeed), value(data.mean3dSpeed), value(data.meanSpread),
      data.observedMs ? returns : '', data.observedMs ? shifts : '', cues, rests,
      period === 'total' ? practice?.pauses : '', period === 'total' ? practice?.losses : '',
      poseBreaks, ...prompt(data.observedMs ? observations?.sun : undefined),
      ...prompt(data.observedMs ? observations?.leaf : undefined),
    ].join(',')
  }
  const rows = practice?.rounds.map(r => {
    const skill = r.skill && skillInfo[r.skill]
    const twoTargets = isShiftRound(practice, r)
    return row('round_' + (r.index + 1), r.focusMs, r.stats, {
      source: r.source,
      activity: skill ? (twoTargets ? 'two_targets_' : 'one_target_') + skill.axis : singleActivity,
      ...(twoTargets ? { shifts: r.cycles } : { returns: r.cycles }),
      cues: r.slowerCueCount, rests: Number(r.earlyRest), poseBreaks: r.poseBreaks, observations: r.observations,
    })
  }) ?? []
  const cycles = example?.shifts ?? practice?.summary.cycles
  const counts = practice?.routine ? routineCounts(practice) : dual ? { shifts: cycles } : { returns: cycles }
  return [columns.join(','), row('total', focusMs, stats, {
    source, activity: practice?.routine ? 'guided_routine' : singleActivity, ...counts,
    cues: practice?.summary.slowerCueCount, rests: practice?.earlyRests,
    poseBreaks: practice?.poseBreaks, observations: example?.observations,
  }), ...rows, ''].join('\r\n')
}
