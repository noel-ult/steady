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

function compose(a: ReturnType<typeof rotation>, b: ReturnType<typeof rotation>) {
  // Independent column-major 4×4 multiplication for combined rotations.
  const data = Array.from({ length: 16 }, (_, index) => {
    const row = index % 4, col = Math.floor(index / 4)
    return [0, 1, 2, 3].reduce((sum, k) => sum + a.data[4 * k + row] * b.data[4 * col + k], 0)
  })
  return { rows: 4, columns: 4, data }
}

describe('head rotation', () => {
  it('extracts yaw and pitch independent of roll in a mixed 3D pose', () => {
    const tracker = new MotionTracker()
    const direction = compose(yaw(12), rotation('x', -16))
    tracker.measure(yaw(0), 0)
    const first = tracker.measure(compose(direction, rotation('z', 30)), 100)!
    expect(first.yawDeg).toBeCloseTo(12)
    expect(first.pitchDeg).toBeCloseTo(-16)
    expect(first.rollDeg).toBeCloseTo(30)
    expect(first.smoothedYawDeg).toBeCloseTo(3)
    expect(first.smoothedPitchDeg).toBeCloseTo(-4)
    expect(first.smoothedRollDeg).toBeCloseTo(7.5)
    expect(first.filteredSpeedDps).toBeCloseTo(50)
    expect(first.swayDeg).toBeCloseTo(2.5)
    const next = tracker.measure(compose(direction, rotation('z', -20)), 200)!
    expect(next.rollDeg).toBeCloseTo(-20)
    expect(next.smoothedRollDeg).toBeCloseTo(0.625)
    expect(next.yawSpeedDps).toBeCloseTo(0)
    expect(next.totalSpeedDps).toBeCloseTo(500)
    expect(next.filteredSpeedDps).toBeCloseTo(37.5)
  })

  it('recovers a mixed pose with roll from a scaled and translated transform', () => {
    const tracker = new MotionTracker()
    const pose = compose(compose(yaw(-32), rotation('x', 27)), rotation('z', -13))
    tracker.measure(pose, 0)
    pose.data = pose.data.map((value, i) => i < 12 ? value * 3.75 : value)
    pose.data.splice(12, 3, 210, -41, -95)
    const sample = tracker.measure(pose, 100)!
    expect(sample.yawDeg).toBeCloseTo(-32)
    expect(sample.pitchDeg).toBeCloseTo(27)
    expect(sample.rollDeg).toBeCloseTo(-13)
    expect(sample.smoothedRollDeg).toBeCloseTo(-13)
    expect(sample.filteredSpeedDps).toBeCloseTo(0)
    expect(sample.totalSpeedDps).toBeCloseTo(0)
  })

  it.each([-1, 1])('filters signed roll over the shortest arc from the %i side', sign => {
    const tracker = new MotionTracker()
    tracker.measure(rotation('z', 179 * sign), 0)
    const first = tracker.measure(rotation('z', -179 * sign), 100)!
    expect(first.rollDeg).toBeCloseTo(-179 * sign)
    expect(first.smoothedRollDeg).toBeCloseTo(179.5 * sign)
    expect(first.totalSpeedDps).toBeCloseTo(20)
    expect(first.filteredSpeedDps).toBeCloseTo(0)
    expect(first.swayDeg).toBeCloseTo(0)
    const second = tracker.measure(rotation('z', -177 * sign), 200)!
    expect(second.smoothedRollDeg).toBeCloseTo(-179.625 * sign)
  })

  it('resets the roll filter on tracking loss or a gap longer than 250 ms', () => {
    const tracker = new MotionTracker()
    tracker.measure(rotation('z', 20), 0)
    expect(tracker.measure(rotation('z', 40), 250)!.smoothedRollDeg).toBeCloseTo(25)
    expect(tracker.measure(rotation('z', -16), 501)).toBeNull()
    expect(tracker.measure(rotation('z', -20), 600)!.smoothedRollDeg).toBeCloseTo(-17)
    expect(tracker.measure(null, 650)).toBeNull()
    expect(tracker.measure(rotation('z', 10), 700)).toBeNull()
    expect(tracker.measure(rotation('z', 2), 800)!.smoothedRollDeg).toBeCloseTo(8)
  })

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
    expect(sample.smoothedYawDeg).toBeCloseTo(-4.5)
    expect(sample.filteredSpeedDps).toBeCloseTo(20)
    expect(sample.swayDeg).toBeCloseTo(1.25)
    expect(tracker.measure(yaw(-12), 225)!.totalSpeedDps).toBeCloseTo(0)
  })

  it.each(['x', 'z'] as const)('reports both axes but excludes roll from pacing speed for %s', axis => {
    const tracker = new MotionTracker()
    tracker.measure(rotation(axis, -12), 0)
    const sample = tracker.measure(rotation(axis, 18), 200)!
    expect(sample.totalSpeedDps).toBeCloseTo(150)
    expect(sample.yawSpeedDps).toBe(0)
    expect(sample.pitchDeg).toBeCloseTo(axis === 'x' ? 18 : 0)
    expect(sample.smoothedPitchDeg).toBeCloseTo(axis === 'x' ? -4.5 : 0)
    expect(sample.rollDeg).toBeCloseTo(axis === 'z' ? 18 : 0)
    expect(sample.smoothedRollDeg).toBeCloseTo(axis === 'z' ? -4.5 : 0)
    expect(sample.filteredSpeedDps).toBeCloseTo(axis === 'x' ? 37.5 : 0)
  })

  it('uses the shortest arc in either direction across the yaw boundary', () => {
    const tracker = new MotionTracker()
    tracker.measure(yaw(179), 100)
    for (const sample of [tracker.measure(yaw(-179), 200)!, tracker.measure(yaw(179), 300)!]) {
      expect(sample.yawSpeedDps).toBeCloseTo(20)
      expect(sample.totalSpeedDps).toBeCloseTo(20)
      expect(sample.swayDeg).toBeLessThan(1)
      expect(sample.filteredSpeedDps).toBeLessThanOrEqual(5.001)
    }
  })

  it('smooths angles by 0.25 per frame and measures speed using capture intervals', () => {
    const tracker = new MotionTracker()
    tracker.measure(yaw(0), 0)
    expect(tracker.measure(yaw(10), 100)!.smoothedYawDeg).toBeCloseTo(2.5)
    expect(tracker.measure(yaw(10), 150)!.filteredSpeedDps).toBeCloseTo(37.5)
    expect(tracker.measure(yaw(10), 250)!.filteredSpeedDps).toBeCloseTo(14.0625)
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
