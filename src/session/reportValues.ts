import { MotionStats, type MotionStatsSnapshot } from '../vision/motionStats'
import { sampleTrace } from '../vision/sampleTrace'
import type { MovementReport } from './movementReport'

export const axes = ['yaw', 'pitch', 'roll'] as const

export interface ReportData {
  stats: MotionStatsSnapshot
  focusMs: number
  practice?: MovementReport
}

export function reportData(practice?: MovementReport): ReportData {
  if (practice) return { practice, stats: practice.stats, focusMs: practice.focusMs }
  // Family can inspect the measurement pipeline without enabling the camera,
  // answering a safety check or creating a practice or journal entry.
  const demo = new MotionStats()
  for (const sample of sampleTrace()) demo.observe(sample)
  return { stats: demo.snapshot(), focusMs: 10_000 }
}

export function widestAxis(stats: MotionStatsSnapshot) {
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

export function reportCsv({ practice, stats, focusMs }: ReportData) {
  // The source is explicit even when the CSV is detached from its screen.
  // Only enumerated labels and numbers can appear in cells. Never export a
  // photo, answer, identifying string, frame timestamp or raw motion trace.
  const source = !practice ? 'simulated' : practice.cameraUsed ? 'camera' : 'timer'
  const activity = !practice ? 'sample' : practice.twoTargets ? 'two_targets' : 'one_target_' + practice.axis
  const columns = [
    'source', 'activity', 'period', 'focus_s', 'observed_s', 'unobserved_s', 'samples',
    ...axes.flatMap(axis => [axis + '_span_deg', axis + '_mean_deg_s']),
    'mean_yaw_pitch_deg_s', 'peak_yaw_pitch_deg_s', 'mean_raw_rotation_deg_s', 'mean_spread_deg',
    'returns_seen', 'shifts_seen', 'slower_cues', 'early_rests', 'pauses', 'tracking_losses',
  ]
  const value = (n?: number | null) => n == null ? '' : n.toFixed(3)
  function row(period: string, focus: number, data: MotionStatsSnapshot, cycles?: number, cues?: number, rests?: number) {
    const count = data.observedMs > 0 ? cycles : undefined
    return [
      source, activity, period, value(focus / 1000), value(data.observedMs / 1000),
      value(Math.max(0, focus - data.observedMs) / 1000), data.samples,
      ...axes.flatMap(axis => [value(data[axis]?.span), value(data[axis]?.meanSpeed)]),
      value(data.meanSpeed), value(data.peakSpeed), value(data.mean3dSpeed), value(data.meanSpread),
      practice?.twoTargets ? '' : count, practice?.twoTargets ? count : '', cues, rests,
      period === 'total' ? practice?.pauses : '', period === 'total' ? practice?.losses : '',
    ].join(',')
  }
  const rows = practice?.rounds.map(r => row('round_' + (r.index + 1), r.focusMs, r.stats,
    r.cycles, r.slowerCueCount, Number(r.earlyRest))) ?? []
  return [columns.join(','), row('total', focusMs, stats, practice?.summary.cycles,
    practice?.summary.slowerCueCount, practice?.earlyRests), ...rows, ''].join('\r\n')
}
