import { describe, expect, it } from 'vitest'
import { MotionTracker, type MotionSample } from '../src/vision/angles'
import { faceCenter, StandingObserver, type MovementAxis } from '../src/vision/movement'
import { TurnDetector } from '../src/vision/turnDetector'

function fixture<T>(observer: { measure(sample: MotionSample): T, interrupt(): void }) {
  let time = 0
  const read = (yaw: number, pitch = 0, extra: Partial<MotionSample> = {}, dt = 100) =>
    observer.measure({
      timestampMs: time += dt, yawDeg: yaw, pitchDeg: pitch,
      smoothedYawDeg: yaw, smoothedPitchDeg: pitch, swayDeg: 0,
      filteredSpeedDps: 0, totalSpeedDps: 0, yawSpeedDps: 0, ...extra,
    })
  return { observer, read }
}

function practice(axis: MovementAxis = 'horizontal', yaw = 0) {
  const camera = fixture(new TurnDetector(axis))
  for (let i = 0; i < 5; i++) camera.read(yaw)
  expect(camera.read(yaw).stage).toBe('ready')
  return camera
}

function trackedCounts(axis: MovementAxis, angles: number[], intervalMs: number) {
  const tracker = new MotionTracker()
  const observer = new TurnDetector(axis)
  const counts = new Set<number>()
  // Feed a full stable reference through the real smoothing filter first.
  const hold = Array<number>(Math.ceil(1000 / intervalMs)).fill(angles[0])
  for (const [frame, degrees] of [...hold, ...angles].entries()) {
    const angle = degrees * Math.PI / 180
    const c = Math.cos(angle), s = Math.sin(angle)
    const data = axis === 'horizontal'
      ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
      : [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
    const sample = tracker.measure({ rows: 4, columns: 4, data }, frame * intervalMs)
    if (sample) {
      const observed = observer.measure(sample)
      if (frame === hold.length - 1) expect(observed.stage).toBe('ready')
      counts.add(observed.cycles)
    }
  }
  return [...counts]
}

describe('guided movement', () => {
  it.each(['horizontal', 'vertical'] as const)('rejects a single %s matrix spike even when smoothing prolongs it', axis => {
    for (const spike of [30, -30]) {
      expect(trackedCounts(axis, [0, 0, 0, spike, 0, 0, 0, 0, 0, 0], 67)).toEqual([0])
    }
  })

  it('rejects a departure when the next matrix is already on the opposite side', () => {
    expect(trackedCounts('horizontal', [0, 0, 50, -10, 0, 0, 0, 0, 0, 0], 67)).toEqual([0])
  })

  it.each(['horizontal', 'vertical'] as const)('counts real %s returns at different capture rates', axis => {
    for (const fps of [8, 15]) {
      for (const peak of [14, -14]) {
        const angles = Array.from({ length: 5 * fps + 1 }, (_, i) =>
          -7 + Math.max(0, 1 - Math.abs(i / fps - 2)) * peak)
        expect(trackedCounts(axis, angles, 1_000 / fps)).toEqual([0, 1])
      }
    }
  })

  it.each([1, -1])('counts a departure and return in direction %i from an off-center start', sign => {
    const { read } = practice('horizontal', -12)
    const turn = (offset: number) => read(-12 + sign * offset)
    expect(turn(0)).toEqual({ cycles: 0, pairs: 0, stage: 'ready' })
    for (const offset of [3, 6, 8, 10, 8, 10, 7, 5, 3, 1]) expect(turn(offset).cycles).toBe(0)
    expect(turn(1)).toEqual({ cycles: 1, pairs: 0, stage: 'alternate' })
    for (const offset of [2, 3, 1, -1, 0, 6, 9, 4, 0]) expect(turn(offset).cycles).toBe(1)
    expect(turn(0).cycles).toBe(2)
    for (let i = 0; i < 10; i++) turn(0)
    expect(turn(0)).toEqual({ cycles: 2, pairs: 0, stage: 'alternate' })
  })

  it('discards an excursion when sparse frames skip the center', () => {
    const { read } = practice()
    read(6)
    expect(read(8).stage).toBe('away')
    expect(read(-6)).toEqual({ cycles: 0, pairs: 0, stage: 'settling' })
    for (const yaw of [-8, 0, 0]) expect(read(yaw).cycles).toBe(0)
  })

  it('ignores jitter, a single outlier and changes in the unfiltered pose', () => {
    const { read } = practice()
    for (const yaw of [0, 1, -1, 1, 0, 2, -2])
      expect(read(yaw, 0, { yawDeg: 13 }).cycles).toBe(0)
    for (const yaw of [10, 1, -8, 0, 4, 3, 4, 0]) expect(read(yaw).cycles).toBe(0)
  })

  it('ignores the other axis and face translation in practice', () => {
    const horizontal = practice().read
    const vertical = practice('vertical').read
    for (const n of [0, 4, 6, 10, 5, 0]) {
      const center = { faceCenterX: 0.3, faceCenterY: 0.3 + n / 40 }
      expect(horizontal(0, n, center).cycles).toBe(0)
      expect(vertical(n, 0, center).cycles).toBe(0)
    }
    for (let i = 0; i < 6; i++) vertical(0)
    for (const pitch of [3, 6, 9, 5, 0]) vertical(0, pitch)
    expect(vertical(0, 0)).toEqual({ cycles: 1, pairs: 0, stage: 'alternate' })
  })

  it('keeps yaw continuous when the reference or the excursion crosses ±180°', () => {
    const { read } = practice('horizontal', 179)
    for (const a of [179, -179, 179, -179]) expect(read(a).cycles).toBe(0)
    for (const a of [-174, -171, -176, 179]) read(a)
    expect(read(179).cycles).toBe(1)
    const other = practice().read
    for (const a of [0, 40, 80, 120, 160, 179, -179, -178, 179, 160, 120, 80, 40, 0]) expect(other(a).cycles).toBe(0)
    expect(other(0).cycles).toBe(1)
  })

  it.each(['horizontal', 'vertical'] as const)('does not count a two-frame %s pose jump as a return', axis => {
    const quiet = Array<number>(41).fill(0)
    expect(trackedCounts(axis, [...quiet, 60, 60, ...quiet], 100)).toEqual([0])
    // A clean return after reacquiring the original centre still counts.
    expect(trackedCounts(axis, [...quiet, 60, 60, ...quiet, 12, 12, 12, 12, ...quiet], 100)).toEqual([0, 1])
  })

  it('drops both active motion and a partial turn on a break, preserving completed cycles', () => {
    const { read, observer } = practice()
    for (const yaw of [0, -6, -9, 0, 0, 6, 9]) read(yaw)
    observer.interrupt()
    expect(read(-20)).toEqual({ cycles: 1, pairs: 0, stage: 'settling' })
    for (let i = 0; i < 5; i++) read(-20)
    for (const yaw of [-14, -10, -20]) read(yaw)
    expect(read(-20)).toEqual({ cycles: 2, pairs: 0, stage: 'alternate' })
  })

  it.each([0, -1, 251])('never bridges frames with an interval of %i ms', dt => {
    const { read } = practice()
    for (const yaw of [0, 6, 9]) read(yaw)
    expect(read(0, 0, {}, dt)).toEqual({ cycles: 0, pairs: 0, stage: 'settling' })
    expect(read(0)).toEqual({ cycles: 0, pairs: 0, stage: 'settling' })
  })

  it.each([{ timestampMs: NaN }, { smoothedYawDeg: Infinity }, { smoothedPitchDeg: NaN }])(
    'restarts from a fresh reference after invalid data %j', invalid => {
      const { read } = practice()
      for (const yaw of [0, 6, 9]) read(yaw)
      expect(read(0, 0, invalid)).toEqual({ cycles: 0, pairs: 0, stage: 'settling' })
      expect(read(0)).toEqual({ cycles: 0, pairs: 0, stage: 'settling' })
    },
  )
})

describe('visible movement during the standing check-in', () => {
  it('uses just the normalized center from a complete set of landmarks', () => {
    const landmarks = Array.from({ length: 478 }, (_, i) => ({ x: i / 477, y: 0.25, z: -1 }))
    const center = faceCenter(landmarks)
    expect(center).toEqual({ faceCenterX: expect.closeTo(0.5), faceCenterY: 0.25 })
    expect(faceCenter()).toBeUndefined()
    expect(faceCenter(landmarks.slice(1))).toBeUndefined()
    landmarks[12].y = NaN
    expect(faceCenter(landmarks)).toBeUndefined()
  })

  it('detects horizontal or vertical translation without rotation or a cycle count', () => {
    const { read } = fixture(new StandingObserver())
    const position = (x: number, y: number) => read(0, 0, { faceCenterX: x, faceCenterY: y })
    for (const y of [0.62, 0.61, 0.63, 0.60]) expect(position(0.4, y).moving).toBe(false)
    expect(position(0.4, 0.54)).toEqual({ moving: true })
    for (let i = 0; i < 12; i++) position(0.4, 0.54)
    expect(position(0.4, 0.54).moving).toBe(false)
    expect(position(0.5, 0.54)).toEqual({ moving: true })
  })

  it('cannot infer a shift across unavailable, out-of-frame, interrupted or stale positions', () => {
    const { observer, read } = fixture(new StandingObserver())
    const center = (y: number) => ({ faceCenterX: 0.6, faceCenterY: y })
    read(0, 0, center(0.8))
    read(0)
    expect(read(0, 0, center(0.6)).moving).toBe(false)
    expect(read(0, 0, center(NaN)).moving).toBe(false)
    expect(read(0, 0, center(0.3)).moving).toBe(false)
    expect(read(0, 0, center(-0.1)).moving).toBe(false)
    expect(read(0, 0, center(0.7)).moving).toBe(false)
    expect(read(0, 0, center(0.2)).moving).toBe(true)
    observer.interrupt()
    expect(read(0, 0, center(0.7)).moving).toBe(false)
    expect(read(0, 0, center(0.2), 251).moving).toBe(false)
  })

  it('also reports angular motion without any face positions and never counts cycles', () => {
    const { read } = fixture(new StandingObserver())
    expect(read(0).moving).toBe(false)
    for (const [yaw, pitch] of [[-8, 0], [-10, 0], [0, 0], [0, 8], [0, 12], [0, 0]])
      expect(read(yaw, pitch)).toEqual({ moving: true })
  })

  it('keeps small shifts near the yaw boundary quiet and clears stale motion on invalid frames', () => {
    const { read } = fixture(new StandingObserver())
    expect(read(179).moving).toBe(false)
    expect(read(-179).moving).toBe(false)
    expect(read(-172).moving).toBe(true)
    expect(read(NaN).moving).toBe(false)
    expect(read(10).moving).toBe(false)
    expect(read(15).moving).toBe(true)
    expect(read(15, 0, {}, 0).moving).toBe(false)
    expect(read(-15).moving).toBe(false)
  })
})
