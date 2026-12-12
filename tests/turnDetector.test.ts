import { describe, expect, it } from 'vitest'
import { MAX_FRAME_GAP_MS, MotionTracker, type MotionSample } from '../src/vision/angles'
import type { MovementAxis } from '../src/vision/movement'
import { TurnDetector } from '../src/vision/turnDetector'

function fixture(axis: MovementAxis = 'horizontal') {
  const detector = new TurnDetector(axis)
  let time = 0
  function read(yaw: number, pitch = 0, extra: Partial<MotionSample> = {}, dt = 100) {
    return detector.measure({
      timestampMs: time += dt, yawDeg: yaw, pitchDeg: pitch,
      smoothedYawDeg: yaw, smoothedPitchDeg: pitch, swayDeg: 0,
      filteredSpeedDps: 0, totalSpeedDps: 0, yawSpeedDps: 0, ...extra,
    })
  }
  function settle(yaw = 0, pitch = 0) {
    for (let i = 0; i < 5; i++) expect(read(yaw, pitch).stage).toBe('settling')
    expect(read(yaw, pitch).stage).toBe('ready')
  }
  function turn(yaw: number) {
    read(yaw)
    expect(read(yaw).stage).toBe('away')
    expect(read(0).stage).toBe('away')
    return read(0)
  }
  return { detector, read, settle, turn }
}

describe('guided turns', () => {
  it('requires four or more continuous frames spanning at least half a second', () => {
    const { read } = fixture()
    expect(read(0, 0, {}, 0).stage).toBe('settling')
    expect(read(0, 0, {}, MAX_FRAME_GAP_MS).stage).toBe('settling')
    expect(read(0, 0, {}, MAX_FRAME_GAP_MS).stage).toBe('settling')
    expect(read(0, 0, {}, 10).stage).toBe('ready')
  })

  it.each(['yawDeg', 'pitchDeg', 'smoothedYawDeg', 'smoothedPitchDeg'] as const)(
    'does not anchor on drift in %s or a disagreement between estimates', key => {
      const { read, settle } = fixture()
      for (let angle = 0; angle <= 10; angle++) {
        expect(read(0, 0, { [key]: angle }).stage).toBe('settling')
      }
      settle(6, -8)
    },
  )

  it('checks the whole calibration window rather than consecutive differences', () => {
    const { read } = fixture()
    for (let i = 0; i < 12; i++) expect(read(i).stage).toBe('settling')
    for (let i = 0; i < 6; i++) read(12)
    expect(read(12).stage).toBe('ready')
  })

  it('accepts small excursions around a nonzero anchor and needs two frames back on both axes', () => {
    const { read, settle } = fixture('vertical')
    settle(-9, 11)
    expect(read(-9, 17).stage).toBe('ready')
    expect(read(-9, 18).stage).toBe('away')
    for (let i = 0; i < 20; i++) expect(read(-9, 21).cycles).toBe(0)
    read(-9, 11)
    expect(read(-12, 11).stage).toBe('away')
    read(-9, 11)
    expect(read(-9, 11, { pitchDeg: 15 }).cycles).toBe(0)
    read(-9, 11)
    expect(read(-9, 11, { smoothedYawDeg: -12 }).cycles).toBe(0)
    expect(read(-9, 11).cycles).toBe(0)
    expect(read(-9, 11)).toEqual({ stage: 'alternate', cycles: 1, pairs: 0 })
    for (const pitch of [8, 4, 2, 6, 10]) read(-9, pitch)
    expect(read(-9, 11)).toEqual({ stage: 'alternate', cycles: 2, pairs: 1 })
  })

  it('recognises only non-overlapping opposite returns as pairs', () => {
    const { settle, turn } = fixture()
    settle()
    expect(turn(-9)).toEqual({ stage: 'alternate', cycles: 1, pairs: 0 })
    expect(turn(-8)).toEqual({ stage: 'alternate', cycles: 2, pairs: 0 })
    expect(turn(7)).toEqual({ stage: 'alternate', cycles: 3, pairs: 1 })
    expect(turn(-7)).toEqual({ stage: 'alternate', cycles: 4, pairs: 1 })
    expect(turn(9)).toEqual({ stage: 'alternate', cycles: 5, pairs: 2 })
  })

  it('cannot accumulate a departure from jitter, isolated outliers or raw/filtered disagreement', () => {
    const { settle, read } = fixture()
    settle()
    for (const yaw of [1, -1, 4, 3, 4, 6, 1, 0, 0, -9, 0, 0, 3]) expect(read(yaw).cycles).toBe(0)
    for (const yawDeg of [0, 2, -10, -8, 0, 0]) expect(read(10, 0, { yawDeg }).stage).toBe('ready')
    expect(read(0).cycles).toBe(0)
    expect(read(0).cycles).toBe(0)
  })

  it.each(['horizontal', 'vertical'] as const)('ignores wrong-axis motion and diagonal drift during %s practice', axis => {
    const { settle, read } = fixture(axis)
    settle()
    for (const n of [3, 5, 10, 7, 2, 0, 0]) {
      const r = axis === 'horizontal' ? read(0, n) : read(n)
      expect(r.cycles).toBe(0)
    }
    for (let i = 0; i < 6; i++) read(0)
    read(9, 9)
    read(9, 9)
    read(0)
    expect(read(0)).toEqual({ stage: 'settling', cycles: 0, pairs: 0 })
  })

  it.each([0, 1])('does not invent a return when crossing with %i observed centre frames', frames => {
    const { read, settle } = fixture()
    settle()
    read(8)
    read(8)
    if (frames) read(0)
    for (const n of [-8, -8, 0]) read(n)
    expect(read(0)).toEqual({ stage: 'settling', cycles: 0, pairs: 0 })
  })

  it('keeps an anchor and excursions spanning the yaw boundary on one continuous arc', () => {
    const { read } = fixture()
    for (const n of [179, -179, 179, -179, 179]) read(n)
    expect(read(-179).stage).toBe('ready')
    for (const n of [-178, -173, -172, -178, 179, 173, 172, 179]) read(n)
    expect(read(-179)).toEqual({ stage: 'alternate', cycles: 2, pairs: 1 })
    const other = fixture()
    other.settle()
    for (const n of [60, 120, 179, -179, -163, -90, -10, 0, 0]) expect(other.read(n).cycles).toBe(0)
  })

  it.each([
    { timestampMs: NaN }, { timestampMs: -1 }, { smoothedYawDeg: Infinity }, { smoothedPitchDeg: -91 },
    { yawDeg: NaN }, { pitchDeg: Infinity }, { yawDeg: 181 }, { pitchDeg: -100 },
  ])('discards a partial turn and unfinished pair on invalid data %j', invalid => {
    const { read, settle, turn } = fixture()
    settle()
    turn(10)
    read(-9)
    read(-9)
    expect(read(0, 0, invalid)).toEqual({ stage: 'settling', cycles: 1, pairs: 0 })
    settle()
    expect(turn(-9)).toEqual({ stage: 'alternate', cycles: 2, pairs: 0 })
  })

  it.each([0, -1, MAX_FRAME_GAP_MS + 1])('never bridges a gap of %i ms', gap => {
    const { read, settle, turn } = fixture()
    settle()
    turn(8)
    read(-8)
    read(-8)
    expect(read(0, 0, {}, gap)).toEqual({ stage: 'settling', cycles: 1, pairs: 0 })
    expect(read(0).stage).toBe('settling')
    for (let i = 0; i < 6; i++) read(0)
    expect(turn(-8)).toEqual({ stage: 'alternate', cycles: 2, pairs: 0 })
  })

  it('keeps final totals across a pause without joining incomplete pairs or excursions', () => {
    const { settle, read, turn, detector } = fixture()
    settle()
    turn(8)
    turn(-8)
    turn(8)
    read(-8)
    read(-8)
    detector.interrupt()
    settle()
    expect(turn(-8)).toEqual({ stage: 'alternate', cycles: 4, pairs: 1 })
  })

  it.each(['crossing', 'off-axis', 'outlier', 'gap', 'lost face'] as const)(
    'requires the original centre after a %s even if a new pose stays still', reason => {
      const { read, detector, settle, turn } = fixture()
      settle()
      turn(-7)
      turn(8)
      turn(9)
      read(-8)
      expect(read(-8).stage).toBe('away')
      if (reason === 'crossing') read(9)
      if (reason === 'off-axis') read(-7, 7)
      if (reason === 'outlier') read(0, 0, { yawDeg: NaN })
      if (reason === 'gap') read(-7, 0, {}, MAX_FRAME_GAP_MS + 1)
      if (reason === 'lost face') detector.interrupt(true)
      for (const [yaw, pitch] of [[9, 0], [0, -8], [-9, 0]]) {
        for (let i = 0; i < 12; i++) {
          expect(read(yaw, pitch)).toEqual({ stage: 'settling', cycles: 3, pairs: 1 })
        }
      }
      settle()
      expect(turn(-9)).toEqual({ stage: 'alternate', cycles: 4, pairs: 1 })
      expect(turn(7)).toEqual({ stage: 'alternate', cycles: 5, pairs: 2 })
    },
  )

  it('relocks across the yaw boundary but permits a new centre after a hard break', () => {
    const { read, detector, settle } = fixture()
    settle(179, 9)
    detector.interrupt(true)
    for (let i = 0; i < 10; i++) expect(read(-175, 9).stage).toBe('settling')
    settle(-179, 9)
    detector.interrupt()
    settle(0, -8)
  })

  it('does not slowly shift centre across successive near-centre reacquisitions', () => {
    const { read, detector, settle } = fixture()
    settle(4, -7)
    detector.interrupt(true)
    settle(5.5, -5.5)
    detector.interrupt(true)
    for (let i = 0; i < 10; i++) expect(read(7, -4).stage).toBe('settling')
    settle(4, -7)
  })
})

describe('input from the smoothed matrix tracker', () => {
  function rotation(axis: MovementAxis, degrees: number) {
    const angle = degrees * Math.PI / 180
    const c = Math.cos(angle), s = Math.sin(angle)
    const data = axis === 'horizontal'
      ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
      : [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
    return { rows: 4, columns: 4, data }
  }

  it.each([0.2, 0.4, 0.6])('never adopts the peak of a continuous ±10° turn at %s Hz', hz => {
    for (const axis of ['horizontal', 'vertical'] as const) {
      for (const fps of [8, 10, 15]) {
        const tracker = new MotionTracker()
        const detector = new TurnDetector(axis)
        let wasSettling = true
        let cycles = 0
        for (let frame = 0; frame <= fps * 23; frame++) {
          const t = frame / fps
          const offset = t < 1 || t >= 21 ? 0 : 10 * Math.sin((t - 1) * 2 * Math.PI * hz)
          const sample = tracker.measure(rotation(axis, -8 + offset), t * 1000)
          if (!sample) continue
          const reading = detector.measure(sample)
          if ((wasSettling && reading.stage === 'ready') || reading.cycles !== cycles) {
            expect(Math.abs(offset), axis + ' ' + fps + ' fps at ' + t + ' s').toBeLessThanOrEqual(2)
          }
          if (t === 1) expect(reading.stage).toBe('ready')
          if (t === 23) expect(['ready', 'alternate']).toContain(reading.stage)
          wasSettling = reading.stage === 'settling'
          cycles = reading.cycles
        }
      }
    }
  })

  it.each(['horizontal', 'vertical'] as const)('observes deliberate %s returns at different input rates', axis => {
    for (const fps of [8, 15]) {
      const tracker = new MotionTracker()
      const detector = new TurnDetector(axis)
      const states = new Set<string>()
      for (let i = 0; i <= fps * 9; i++) {
        const t = i / fps
        const peak = (at: number) => Math.max(0, 1 - Math.abs(t - at))
        const angle = 10 * (peak(2) - peak(6)) + (i === 4 * fps ? 30 : 0)
        const sample = tracker.measure(rotation(axis, angle), t * 1000)
        if (!sample) continue
        const reading = detector.measure(sample)
        states.add(reading.stage)
        if (t >= 4 && t < 5) expect(reading).toEqual({ stage: 'alternate', cycles: 1, pairs: 0 })
        if (i === 9 * fps) expect(reading).toEqual({ stage: 'alternate', cycles: 2, pairs: 1 })
      }
      expect([...states]).toEqual(['settling', 'ready', 'away', 'alternate'])
    }
  })
})
