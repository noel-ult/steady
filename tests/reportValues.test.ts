import { describe, it, expect } from 'vitest'
import { MovementRecorder } from '../src/session/movementReport'
import { reportCsv, reportData, seconds, widestAxis, coverageText } from '../src/session/reportValues'
import { initialSession } from '../src/session/machine'
import { BLOCK_MS } from '../src/session/clock'
import { skills, skillSettings } from '../src/session/routine'
import { sampleTrace } from '../src/vision/sampleTrace'

function csv() {
  const recorder = new MovementRecorder('horizontal', true)
  recorder.sync({ ...initialSession(), twoTargets: true, phase: 'focus', originMs: 0, camera: true, tracking: 'live' })
  for (const frame of sampleTrace()) recorder.observe(frame)
  const report = recorder.finish({
    mode: 'practice', outcome: 'unwell', shifts: true, activeSeconds: 10, slowerCueCount: 0, trackedSeconds: 10, cycles: 0,
  })
  return reportCsv(reportData(report))
}

function routineRows(frameCounts: number[]) {
  const recorder = new MovementRecorder('horizontal', false)
  const frames = sampleTrace()
  let cycles = 0
  for (const [index, count] of frameCounts.entries()) {
    const settings = skillSettings(skills[index])
    const elapsedMs = index * BLOCK_MS
    const camera = count > 0
    if (count > 1) cycles += settings.twoTargets ? 1 : index === 0 ? 2 : 0
    recorder.sync({
      ...initialSession(), ...settings, routine: skills, phase: 'focus', originMs: 0,
      elapsedMs, camera, tracking: camera ? 'live' : 'timed', cycles,
      shift: settings.twoTargets ? { cue: 'sunHead', stage: 'seen', since: elapsedMs, displacementDeg: 8.5 } : undefined,
    })
    for (const frame of frames.slice(0, count)) recorder.observe({ ...frame, timestampMs: elapsedMs + frame.timestampMs })
  }
  const report = recorder.finish({
    mode: 'practice', outcome: 'stopped', activeSeconds: frameCounts.length * BLOCK_MS / 1000,
    trackedSeconds: frameCounts.filter(Boolean).length * BLOCK_MS / 1000, slowerCueCount: 0,
  })
  const [headers, ...rows] = reportCsv(reportData(report)).trim().split('\r\n').map(line => line.split(','))
  return rows.map(row => Object.fromEntries(headers.map((key, i) => [key, row[i]])))
}

describe('report values', () => {
  it('exports separate routine totals and identifies the axis, movement and prompts of each skill', () => {
    const rows = routineRows([2, 2, 2, 2])
    expect(rows).toMatchObject([
      { period: 'total', activity: 'guided_routine', returns_seen: '2', shifts_seen: '2', sun_prompt: '' },
      { period: 'round_1', activity: 'one_target_horizontal', returns_seen: '2', shifts_seen: '', sun_prompt: '' },
      { period: 'round_2', activity: 'one_target_vertical', returns_seen: '0', shifts_seen: '', sun_prompt: '' },
      { period: 'round_3', activity: 'two_targets_horizontal', returns_seen: '', shifts_seen: '1',
        sun_prompt: 'seen', sun_change_deg: '8.500', leaf_prompt: 'not_prompted' },
      { period: 'round_4', activity: 'two_targets_vertical', returns_seen: '', shifts_seen: '1',
        sun_prompt: 'seen', sun_change_deg: '8.500', leaf_prompt: 'not_prompted' },
    ])
    expect(JSON.stringify(rows)).not.toMatch(/timestamp|answer|face|landmark|clear|NaN|Infinity|undefined/)
  })

  it('leaves unobserved routine counts and prompts blank and omits unstarted rounds', () => {
    expect(routineRows([2, 2, 1, 0])).toMatchObject([
      { source: 'mixed', returns_seen: '2', shifts_seen: '' },
      { source: 'camera', returns_seen: '2' },
      { source: 'camera', returns_seen: '0' },
      { source: 'camera', samples: '1', shifts_seen: '', sun_prompt: '', sun_change_deg: '' },
      { source: 'timer', samples: '0', shifts_seen: '', sun_prompt: '', sun_change_deg: '' },
    ])
    expect(routineRows([0])).toMatchObject([
      { source: 'timer', activity: 'guided_routine', returns_seen: '', shifts_seen: '' },
      { source: 'timer', activity: 'one_target_horizontal', returns_seen: '', shifts_seen: '' },
    ])
  })

  it('never substitutes sample data for a timed practice', () => {
    const recorder = new MovementRecorder('vertical', false)
    recorder.sync({ ...initialSession(), phase: 'focus', originMs: 1000, tracking: 'timed' })
    const data = reportData(recorder.finish({
      mode: 'practice', activeSeconds: 30, slowerCueCount: 0, trackedSeconds: 0, outcome: 'stopped',
    }))
    expect(data.stats.samples).toBe(0)
    expect(data.focusMs).toBe(20_000)
    const row = reportCsv(data).split('\r\n')[1].split(',')
    expect(row.slice(0, 7)).toEqual(['timer', 'one_target_vertical', 'total', '20.000', '0.000', '20.000', '0'])
    expect(row.slice(7, 19)).toEqual(Array(12).fill(''))
  })

  it('labels the simulated trace and gives it no counts or outcome', () => {
    const data = reportData()
    expect(data.stats.samples).toBe(100)
    expect(data.stats.observedMs).toBe(9900)
    expect(data.stats.yaw?.span).toBeCloseTo(28, 0)
    const row = reportCsv(data).split('\r\n')[1].split(',')
    expect(row.slice(0, 3)).toEqual(['simulated', 'sample', 'total'])
    expect(row.slice(17)).toEqual(Array(11).fill(''))
  })

  it('keeps zero detections distinct from the wrong exercise and missing measurements', () => {
    const [headers, total, round] = csv().trim().split('\r\n').map(row => row.split(','))
    for (const row of [total, round]) {
      expect(row).toHaveLength(headers.length)
      expect(row[0]).toBe('camera')
      expect(row[headers.indexOf('returns_seen')]).toBe('')
      expect(row[headers.indexOf('shifts_seen')]).toBe('0')
      expect(Number(row[headers.indexOf('yaw_span_deg')])).toBeGreaterThan(26)
    }
    expect(csv()).not.toMatch(/unwell|symptom|answer|timestamp|sessionId|face|landmark|clear|contacts?|NaN|Infinity|undefined/)
  })

  it('avoids claiming a dominant direction for ties or an unavailable axis', () => {
    const { stats } = reportData()
    const axis = (span: number) => ({ span, meanSpeed: 1 })
    const tied = { ...stats, yaw: axis(8.023), pitch: axis(8.01), roll: axis(4) }
    expect(widestAxis(tied)).toBeUndefined()
    expect(widestAxis({ ...tied, pitch: null })).toBeUndefined()
    expect(widestAxis({ ...tied, roll: axis(9) })).toBe('roll')
    expect(widestAxis({ ...tied, pitch: axis(9) })).toBe('pitch')
    expect(widestAxis({ ...tied, yaw: axis(9) })).toBe('yaw')
  })

  it('does not round away partial coverage or short interruptions', () => {
    expect(coverageText(0, 0)).toBe('—')
    expect(coverageText(0, 1000)).toBe('0%')
    expect(coverageText(30, 20_000)).toBe('<1%')
    expect(coverageText(17_980, 18_000)).toBe('>99%')
    expect(coverageText(18_000, 18_000)).toBe('100%')
    expect(seconds(5)).toBe('<0.1')
    expect(seconds(0)).toBe('0.0')
    expect(seconds(1200)).toBe('1.2')
  })
})
