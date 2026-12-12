import { describe, expect, it } from 'vitest'
import { MAX_FRAME_GAP_MS, MotionTracker, type MotionSample } from '../src/vision/angles'
import { LiveMotion } from '../src/vision/liveMotion'

function fixture() {
  let now = 0
  const observer = new LiveMotion()
  const read = (yaw = 0, pitch = 0, extra: Partial<MotionSample> = {}, dt = 100) =>
    observer.observe({
      timestampMs: now += dt, yawDeg: yaw, pitchDeg: pitch, smoothedYawDeg: yaw,
      smoothedPitchDeg: pitch, swayDeg: 0, filteredSpeedDps: 0, totalSpeedDps: 0, yawSpeedDps: 0,
      ...extra,
    })
  const settle = (yaw = 0, pitch = 0) => {
    read(yaw, pitch)
    read(yaw, pitch)
    return read(yaw, pitch)
  }
  return { observer, read, settle }
}

describe('natural head movement during a seated session', () => {
  it('waits for a stable personal reference and counts time between adjacent observations', () => {
    const { observer, read } = fixture()
    expect(observer.snapshot()).toEqual({ state: 'waiting', trackedMs: 0, samples: 0, returns: 0 })
    expect(read(-16, 9)).toEqual({ state: 'waiting', trackedMs: 0, samples: 1, returns: 0 })
    for (const yaw of [-10, -4, 2, 8]) expect(read(yaw, 9).state).toBe('waiting')
    expect(read(8, 9, { pitchDeg: 19 }).state).toBe('waiting')
    expect(read(8, 9).state).toBe('waiting')
    expect(read(8.4, 9.1).state).toBe('waiting')
    expect(read(8, 9)).toEqual({ state: 'visible', trackedMs: 800, samples: 9, returns: 0 })
    const prior = observer.snapshot()
    expect(read(8, 9, {}, MAX_FRAME_GAP_MS).trackedMs).toBe(800 + MAX_FRAME_GAP_MS)
    expect(prior.trackedMs).toBe(800)
  })

  it.each([[10, 0], [-9, 0], [0, 9], [0, -9], [4, -4]])(
    'recognizes a real return after a two-axis offset of (%i, %i)', (dx, dy) => {
      const { read, settle } = fixture()
      const origin = () => read(-12, 8)
      const away = () => read(-12 + dx, 8 + dy)
      expect(settle(-12, 8).state).toBe('visible')
      expect(away().state).toBe('visible')
      expect(away().state).toBe('moved')
      expect(origin().returns).toBe(0)
      expect(origin().returns).toBe(0)
      expect(origin()).toMatchObject({ state: 'returned', returns: 1 })
      for (let i = 0; i < 9; i++) expect(origin().state).toBe('returned')
      for (let i = 0; i < 5; i++) origin()
      expect(origin()).toMatchObject({ state: 'visible', returns: 1 })
    },
  )

  it('lets a new excursion replace return feedback and counts only one return per excursion', () => {
    const { read, settle } = fixture()
    settle()
    for (let i = 0; i < 3; i++) {
      read(8)
      expect(read(10)).toMatchObject({ state: 'moved', returns: i })
      expect(settle()).toMatchObject({ state: 'returned', returns: i + 1 })
    }
  })

  it('rejects jitter, a single outlier, opposite spikes and conflicting raw or filtered motion', () => {
    const { read, settle } = fixture()
    settle()
    for (const yaw of [1, -1, 4, 0, 9, -9, 0, 12, 0]) expect(read(yaw).state).toBe('visible')
    for (const yaw of [0, 0, 9, 9, 9, 9])
      expect(read(yaw, 0, { yawDeg: yaw ? 0 : 9, pitchDeg: 10 }).state).toBe('visible')
    expect(settle().returns).toBe(0)
  })

  it('does not credit crossing the starting pose, crossing just one axis or a short pass through', () => {
    const { read, settle } = fixture()
    settle()
    read(10)
    read(10)
    for (const yaw of [-9, -10, -1.8, 0, 1.8, 10, 7, 0, -8, -11])
      expect(read(yaw)).toMatchObject({ state: 'moved', returns: 0 })
    expect(settle(0, 5).returns).toBe(0)
    for (let i = 0; i < 4; i++) expect(read(0, 0, { pitchDeg: 7 }).returns).toBe(0)
    expect(settle().returns).toBe(1)
  })

  it('works around the yaw seam without turning a wrap into a movement', () => {
    const { read, settle } = fixture()
    for (const yaw of [179.5, -179.8, 179.6, -179.3, 179.2]) read(yaw)
    expect(read(-179.6)).toMatchObject({ state: 'visible', returns: 0 })
    read(-173)
    expect(read(-171).state).toBe('moved')
    expect(settle(-179.9)).toMatchObject({ state: 'returned', returns: 1 })
  })

  it('uses the cluster average even if the last calibration frame is at its edge', () => {
    const { read, settle } = fixture()
    read()
    read(-2)
    expect(read(2).state).toBe('visible')
    expect(settle(6).state).toBe('moved')
    expect(settle().returns).toBe(1)
  })

  it('clears partial movement and recalibrates after interruption, without discarding previous totals', () => {
    const { read, settle, observer } = fixture()
    settle()
    settle(9)
    settle()
    settle(-9)
    const before = read()
    observer.interrupt()
    expect(observer.snapshot()).toEqual({ ...before, state: 'waiting' })
    expect(read(-20)).toEqual({ ...before, state: 'waiting', samples: before.samples + 1 })
    expect(settle(-20)).toMatchObject({ state: 'visible', returns: 1 })
    expect(settle(0)).toMatchObject({ state: 'moved', returns: 1 })
    expect(settle(-20)).toMatchObject({ state: 'returned', returns: 2 })
  })

  it('never joins two observations across a stale gap', () => {
    const { read, settle } = fixture()
    settle()
    const before = settle(9)
    expect(read(0, 0, {}, MAX_FRAME_GAP_MS + 1)).toEqual({
      ...before, state: 'waiting', samples: before.samples + 1,
    })
    expect(settle()).toMatchObject({ state: 'visible', returns: 0, trackedMs: before.trackedMs + 300 })
  })

  it.each([
    { timestampMs: 600 }, { timestampMs: 50 }, { timestampMs: NaN }, { yawDeg: NaN },
    { pitchDeg: Infinity }, { smoothedPitchDeg: NaN }, { smoothedYawDeg: -Infinity },
    { faceCenterX: NaN }, { totalSpeedDps: Infinity }, { swayDeg: NaN },
  ])('rejects an invalid or stale observation %j without bridging the interval', invalid => {
    const { read, settle } = fixture()
    settle()
    const before = settle(9)
    expect(read(0, 0, invalid)).toEqual({ ...before, state: 'waiting' })
    expect(read(0, 0, { timestampMs: 590 })).toEqual({ ...before, state: 'waiting' })
    expect(read()).toEqual({ ...before, samples: before.samples + 1, state: 'waiting' })
    expect(settle()).toMatchObject({ state: 'visible', returns: 0, trackedMs: before.trackedMs + 300 })
  })

  it.each([8, 15])('filters a matrix spike, then sees a gradual return at %i fps', fps => {
    const tracker = new MotionTracker()
    const observer = new LiveMotion()
    for (let i = 0; i < 7 * fps; i++) {
      const t = i / fps
      const degrees = i === fps ? 50 : 14 * Math.max(0, 1 - Math.abs(t - 4))
      const a = degrees * Math.PI / 180
      const c = Math.cos(a), s = Math.sin(a)
      const data = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
      const sample = tracker.measure({ rows: 4, columns: 4, data }, t * 1000)
      if (sample) observer.observe(sample)
      if (t < 4) expect(observer.snapshot().returns).toBe(0)
    }
    expect(observer.snapshot().returns).toBe(1)
  })
})
