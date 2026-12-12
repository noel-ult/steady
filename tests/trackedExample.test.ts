import { describe, expect, it } from 'vitest'
import { reportCsv, reportData } from '../src/session/reportValues'
import { EXAMPLE_MS, ExampleTracker, trackedPose } from '../src/session/trackedExample'
import { MotionTracker } from '../src/vision/angles'

function matrix(yaw: number) {
  const angle = yaw * Math.PI / 180
  const c = Math.cos(angle), s = Math.sin(angle)
  return { rows: 4, columns: 4, data: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] }
}

function run(yawAt: (ms: number) => number) {
  const tracker = new ExampleTracker()
  const motion = new MotionTracker()
  const transitions = new Set<string>()
  for (let ms = 0; ms <= EXAMPLE_MS; ms += 100) {
    const sample = motion.measure(matrix(yawAt(ms)), ms)
    const { guide, result } = tracker.observe(ms, sample)
    transitions.add(guide.cue)
    if (result) return { result, cues: [...transitions] }
  }
  throw Error('Example did not finish')
}

describe('measured model example', () => {
  it('moves the illustrated eyes first and credits only the later measured head shifts', () => {
    expect(trackedPose(2000)).toMatchObject({ yaw: 0, gazeYaw: -15 })
    expect(trackedPose(11_000)).toMatchObject({ yaw: -15, gazeYaw: 15 })
    const { result, cues } = run(ms => trackedPose(ms).yaw)
    expect(cues).toEqual(['sunEyes', 'sunHead', 'leafEyes', 'leafHead', 'restHead'])
    expect(result).toMatchObject({
      shifts: 2, focusMs: EXAMPLE_MS, stats: { observedMs: 17_800, samples: 179 },
      observations: { sun: { state: 'seen' }, leaf: { state: 'seen' } },
    })
    const report = reportData(undefined, result)
    expect(report.practice).toBeUndefined()
    const csv = reportCsv(report)
    const [keys, values] = csv.trim().split('\r\n').map(line => line.split(','))
    expect(csv.trim().split('\r\n')).toHaveLength(2)
    const row = Object.fromEntries(keys.map((key, i) => [key, values[i]]))
    expect(row).toMatchObject({
      source: 'simulated', activity: 'two_targets', shifts_seen: '2',
      sun_prompt: 'seen', leaf_prompt: 'seen', returns_seen: '', tracking_losses: '',
    })
    expect(Number(row.sun_change_deg)).toBeGreaterThan(12)
    expect(Number(row.leaf_change_deg)).toBeGreaterThan(27)
    expect(JSON.stringify(report)).not.toMatch(/mesh|faceCenter|timestamp|landmark|summary|history/)
  })

  it('never credits the illustrated poses when the measured head stays still', () => {
    const { result, cues } = run(() => 6)
    expect(cues).toEqual(['sunEyes', 'sunHead', 'restHead'])
    expect(result.shifts).toBe(0)
    expect(result.focusMs).toBeLessThan(EXAMPLE_MS)
    expect(result.observations).toEqual({ sun: { state: 'notSeen' }, leaf: { state: 'notPrompted' } })
    expect(reportCsv(reportData(undefined, result))).toContain(',not_seen,,not_prompted,')
  })

  it('uses the measured amplitude even if it differs from the visual illustration', () => {
    const { result } = run(ms => ms >= 14_000 ? 7 : ms >= 5000 ? -8 : 0)
    expect(result.shifts).toBe(2)
    const { sun, leaf } = result.observations
    if (sun.state !== 'seen' || leaf.state !== 'seen') throw Error('Missing shifts')
    expect(sun.displacementDeg).toBeGreaterThan(6)
    expect(sun.displacementDeg).toBeLessThan(9)
    expect(leaf.displacementDeg).toBeGreaterThan(13)
    expect(leaf.displacementDeg).toBeLessThan(16)
  })

  it('fails visibly on missing, out-of-sync or discontinuous model data', () => {
    const tracker = new ExampleTracker()
    tracker.observe(0, null)
    const motion = new MotionTracker()
    motion.measure(matrix(0), 0)
    expect(() => tracker.observe(100, null)).toThrow('Missing model frame')
    expect(() => tracker.observe(100, motion.measure(matrix(0), 200))).toThrow('Missing model frame')
    expect(() => run(ms => ms === 5600 ? 90 : 0)).toThrow('Interrupted model tracking')
  })
})
