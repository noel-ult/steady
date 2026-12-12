import { describe, it, expect } from 'vitest'
import { MovementRecorder } from '../src/session/movementReport'
import { reportCsv, reportData, seconds, widestAxis, coverageText } from '../src/session/reportValues'
import { initialSession } from '../src/session/machine'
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

describe('report values', () => {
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
