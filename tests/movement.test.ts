import { describe, expect, it } from 'vitest'
import { MotionTracker, type MotionSample } from '../src/vision/angles'
import { faceCenter, MovementObserver, type MovementAxis } from '../src/vision/movement'

function fixture(axis: MovementAxis | 'standing' = 'horizontal') {
  const observer = new MovementObserver(axis)
  let time = 0
  const read = (yaw: number, pitch = 0, extra: Partial<MotionSample> = {}, dt = 100) =>
    observer.measure({
      timestampMs: time += dt, yawDeg: yaw, pitchDeg: pitch,
      smoothedYawDeg: yaw, smoothedPitchDeg: pitch, swayDeg: 0,
      filteredSpeedDps: 0, totalSpeedDps: 0, yawSpeedDps: 0, ...extra,
    })
  return { observer, read }
}

function trackedCounts(axis: MovementAxis, angles: number[], intervalMs: number) {
  const tracker = new MotionTracker()
  const observer = new MovementObserver(axis)
  const counts = new Set<number>()
  for (const [frame, degrees] of angles.entries()) {
    const angle = degrees * Math.PI / 180
    const c = Math.cos(angle), s = Math.sin(angle)
    const data = axis === 'horizontal'
      ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
      : [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
    const sample = tracker.measure({ rows: 4, columns: 4, data }, frame * intervalMs)
    if (sample) counts.add(observer.measure(sample).cycles)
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
    const { read } = fixture()
    const turn = (offset: number) => read(-12 + sign * offset)
    expect(turn(0)).toEqual({ cycles: 0, moving: false })
    for (const offset of [3, 6, 8, 10, 8, 10, 7, 5, 3]) expect(turn(offset).cycles).toBe(0)
    expect(turn(1)).toEqual({ cycles: 1, moving: true })
    for (const offset of [2, 3, 1, -1, 0, 6, 9, 4]) expect(turn(offset).cycles).toBe(1)
    expect(turn(0).cycles).toBe(2)
    for (let i = 0; i < 10; i++) turn(0)
    expect(turn(0)).toEqual({ cycles: 2, moving: false })
  })

  it('counts both excursions when sparse frames skip the center', () => {
    const { read } = fixture()
    for (const yaw of [0, 6, 8]) read(yaw)
    expect(read(-6).cycles).toBe(1)
    read(-8)
    expect(read(0).cycles).toBe(2)
  })

  it('ignores jitter, a single outlier and changes in the unfiltered pose', () => {
    const { read } = fixture()
    for (const yaw of [0, 1, -1, 1, 0, 2, -2])
      expect(read(yaw, 0, { yawDeg: 13 })).toEqual({ cycles: 0, moving: false })
    for (const yaw of [10, 1, -8, 0, 4, 3, 4, 0]) expect(read(yaw).cycles).toBe(0)
  })

  it('ignores the other axis and face translation in practice', () => {
    const horizontal = fixture().read
    const vertical = fixture('vertical').read
    for (const n of [0, 4, 6, 10, 5, 0]) {
      const center = { faceCenterX: 0.3, faceCenterY: 0.3 + n / 40 }
      expect(horizontal(0, n, center)).toEqual({ cycles: 0, moving: false })
      expect(vertical(n, 0, center)).toEqual({ cycles: 0, moving: false })
    }
    for (const pitch of [3, 6, 9, 5]) vertical(0, pitch)
    expect(vertical(0, 0)).toEqual({ cycles: 1, moving: true })
  })

  it('keeps yaw continuous when the reference or the excursion crosses ±180°', () => {
    const { read } = fixture()
    for (const a of [179, -179, 179, -179]) expect(read(a)).toEqual({ cycles: 0, moving: false })
    for (const a of [-174, -171, -176]) read(a)
    expect(read(179).cycles).toBe(1)
    const other = fixture().read
    for (const a of [0, 60, 120, 179, -179, -178, 179, 120, 60]) expect(other(a).cycles).toBe(0)
    expect(other(0).cycles).toBe(1)
  })

  it('drops both active motion and a partial turn on a break, preserving completed cycles', () => {
    const { read, observer } = fixture()
    for (const yaw of [0, -6, -9, 0, 6, 9]) read(yaw)
    observer.interrupt()
    expect(read(-20)).toEqual({ cycles: 1, moving: false })
    read(-14)
    read(-10)
    expect(read(-20).cycles).toBe(2)
  })

  it.each([0, -1, 251])('never bridges frames with an interval of %i ms', dt => {
    const { read } = fixture()
    for (const yaw of [0, 6, 9]) read(yaw)
    expect(read(0, 0, {}, dt)).toEqual({ cycles: 0, moving: false })
    expect(read(0)).toEqual({ cycles: 0, moving: false })
  })

  it.each([{ timestampMs: NaN }, { smoothedYawDeg: Infinity }, { smoothedPitchDeg: NaN }])(
    'restarts from a fresh reference after invalid data %j', invalid => {
      const { read } = fixture()
      for (const yaw of [0, 6, 9]) read(yaw)
      expect(read(0, 0, invalid)).toEqual({ cycles: 0, moving: false })
      expect(read(0)).toEqual({ cycles: 0, moving: false })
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
    const { read } = fixture('standing')
    const position = (x: number, y: number) => read(0, 0, { faceCenterX: x, faceCenterY: y })
    for (const y of [0.62, 0.61, 0.63, 0.60]) expect(position(0.4, y).moving).toBe(false)
    expect(position(0.4, 0.54)).toEqual({ cycles: 0, moving: true })
    for (let i = 0; i < 12; i++) position(0.4, 0.54)
    expect(position(0.4, 0.54).moving).toBe(false)
    expect(position(0.5, 0.54)).toEqual({ cycles: 0, moving: true })
  })

  it('cannot infer a shift across unavailable, out-of-frame, interrupted or stale positions', () => {
    const { observer, read } = fixture('standing')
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
    const { read } = fixture('standing')
    expect(read(0).moving).toBe(false)
    for (const [yaw, pitch] of [[-8, 0], [-10, 0], [0, 0], [0, 8], [0, 12], [0, 0]])
      expect(read(yaw, pitch)).toEqual({ cycles: 0, moving: true })
  })
})
