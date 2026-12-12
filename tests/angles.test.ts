import { describe, expect, it } from 'vitest'
import { MotionTracker } from '../src/vision/angles'
import { sampleTrace } from '../src/vision/sampleTrace'

function rotation(axis: 'x' | 'y' | 'z', degrees: number) {
  const c = Math.cos(degrees * Math.PI / 180)
  const s = Math.sin(degrees * Math.PI / 180)
  const columns = {
    x: [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0],
    y: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0],
    z: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0],
  }
  return { rows: 4, columns: 4, data: [...columns[axis], 0, 0, 0, 1] }
}

const yaw = (degrees: number) => rotation('y', degrees)

describe('head rotation', () => {
  it('seeds from one pose, measures capture intervals, and ignores scale and translation', () => {
    const tracker = new MotionTracker()
    const pose = yaw(-12)
    pose.data = pose.data.map((x, i) => x * [3, 0.25, 2, 1][Math.floor(i / 4)])
    pose.data.splice(12, 3, 4, 15, -70)
    expect(tracker.measure(yaw(-2), 0)).toBeNull()
    const sample = tracker.measure(pose, 125)!
    expect(sample.timestampMs).toBe(125)
    expect(sample.yawDeg).toBeCloseTo(-12)
    expect(sample.yawSpeedDps).toBeCloseTo(80)
    expect(sample.totalSpeedDps).toBeCloseTo(80)
    expect(sample.filteredSpeedDps).toBeCloseTo(80)
    expect(tracker.measure(yaw(-12), 225)!.totalSpeedDps).toBeCloseTo(0)
  })

  it.each(['x', 'z'] as const)('counts %s rotation in total speed only', axis => {
    const tracker = new MotionTracker()
    tracker.measure(rotation(axis, -12), 0)
    const sample = tracker.measure(rotation(axis, 18), 200)!
    expect(sample.totalSpeedDps).toBeCloseTo(150)
    expect(sample.yawSpeedDps).toBe(0)
    expect(sample.filteredSpeedDps).toBe(0)
  })

  it('uses the shortest arc in either direction across the yaw boundary', () => {
    const tracker = new MotionTracker()
    tracker.measure(yaw(179), 100)
    for (const sample of [tracker.measure(yaw(-179), 200)!, tracker.measure(yaw(179), 300)!]) {
      expect(sample.yawSpeedDps).toBeCloseTo(20)
      expect(sample.totalSpeedDps).toBeCloseTo(20)
    }
  })

  it('applies a 150 ms time constant even with irregular frame spacing', () => {
    const tracker = new MotionTracker()
    tracker.measure(yaw(0), 0)
    tracker.measure(yaw(10), 100)
    expect(tracker.measure(yaw(10), 150)!.filteredSpeedDps).toBeCloseTo(100 * Math.exp(-50 / 150))
    expect(tracker.measure(yaw(10), 250)!.filteredSpeedDps).toBeCloseTo(100 * Math.exp(-1))
  })

  it('ignores invalid or out-of-order timestamps, and resets only past 250 ms', () => {
    const tracker = new MotionTracker()
    tracker.measure(yaw(0), 100)
    for (const time of [100, -1, NaN, Infinity]) expect(tracker.measure(yaw(170), time)).toBeNull()
    expect(tracker.measure(yaw(25), 350)!.yawSpeedDps).toBeCloseTo(100)
    expect(tracker.measure(yaw(-60), 601)).toBeNull()
    expect(tracker.measure(yaw(-60), 701)!.filteredSpeedDps).toBe(0)
  })

  it('drops missing or invalid transforms and never bridges across them', () => {
    const broken = (index: number, value: number) => {
      const matrix = yaw(0)
      matrix.data[index] = value
      return matrix
    }
    const invalid = [
      null, undefined, { ...yaw(0), rows: 3 }, { ...yaw(0), columns: 5 },
      { ...yaw(0), data: [1, 0, 0] }, broken(12, NaN), broken(8, Infinity),
      broken(11, 20), broken(15, 0), broken(5, 0), broken(0, -1),
      broken(4, 1), rotation('x', 89.99),
    ]
    for (const matrix of invalid) {
      const tracker = new MotionTracker()
      tracker.measure(yaw(0), 0)
      tracker.measure(yaw(10), 100)
      expect(tracker.measure(matrix, 150)).toBeNull()
      expect(tracker.tracking).toBe(false)
      expect(tracker.measure(yaw(150), 200)).toBeNull()
      expect(tracker.measure(yaw(150), 300)!.filteredSpeedDps).toBe(0)
    }
  })
})

it('replays ten deterministic seconds with separated short and extended fast turns', () => {
  const trace = sampleTrace()
  expect(trace).toEqual(sampleTrace())
  expect(trace).toHaveLength(100)
  const bursts: { start: number; end: number }[] = []
  trace.forEach((sample, i) => {
    expect(sample.timestampMs).toBe((i + 1) * 100)
    expect(Math.abs(sample.yawDeg)).toBeLessThanOrEqual(32)
    if (sample.filteredSpeedDps <= 45) return
    const last = bursts.at(-1)
    if (last?.end === sample.timestampMs - 100) last.end = sample.timestampMs
    else bursts.push({ start: sample.timestampMs, end: sample.timestampMs })
  })
  expect(bursts).toHaveLength(2)
  expect(bursts[0].end - bursts[0].start).toBeGreaterThan(300)
  expect(bursts[0].end - bursts[0].start).toBeLessThan(2000)
  expect(bursts[1].start - bursts[0].end).toBeGreaterThan(2000)
  expect(bursts[1].end - bursts[1].start).toBeGreaterThanOrEqual(2500)
})
