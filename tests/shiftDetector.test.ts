import { describe, expect, it } from 'vitest'
import { MAX_FRAME_GAP_MS, MotionTracker, type MotionSample } from '../src/vision/angles'
import type { MovementAxis } from '../src/vision/movement'
import { ShiftDetector, type ShiftStage } from '../src/vision/shiftDetector'

function fixture(axis?: MovementAxis) {
  const detector = new ShiftDetector(axis)
  let time = 0
  function read(phase: 'eyes' | 'head', yaw: number, overrides: Partial<MotionSample> = {}, gap = 100, cueStart = 0) {
    return detector.measure({
      timestampMs: time += gap, yawDeg: yaw, smoothedYawDeg: yaw,
      pitchDeg: 0, smoothedPitchDeg: 0, yawSpeedDps: 0, totalSpeedDps: 0,
      filteredSpeedDps: 0, swayDeg: 0, ...overrides,
    }, phase, cueStart)
  }
  function prepare(yaw = 0) {
    for (let i = 0; i < 6; i++) read('eyes', yaw)
    expect(read('eyes', yaw)).toBe('ready')
  }
  function hold(yaw: number) {
    for (let i = 0; i < 4; i++) expect(read('head', yaw)).not.toBe('seen')
    return read('head', yaw)
  }
  return { detector, read, prepare, hold }
}

describe('two-target head shift', () => {
  it('does not count a settled yaw change across a roll discontinuity', () => {
    const { prepare, read, detector } = fixture()
    prepare()
    read('eyes', 0, { rollDeg: 0 })
    for (let i = 0; i < 12; i++) expect(read('head', 12, { rollDeg: 55 })).toBe('settling')
    expect(detector.displacementDeg).toBeUndefined()
  })

  it('keeps the last delayed eyes frame in the reference across the change of cue', () => {
    const { read, prepare, hold } = fixture()
    prepare() // Last frame at 700 ms, then 830 ms is delivered after the 850 ms cue.
    expect(read('head', 0, {}, 130, 850)).toBe('ready')
    expect(read('head', 0, {}, 130, 850)).toBe('ready')
    expect(hold(8)).toBe('seen')
  })

  it('cannot credit movement that was captured before the cue or seed a new target from old frames', () => {
    const { read, prepare } = fixture()
    prepare()
    expect(read('head', 8, {}, 130, 850)).toBe('settling')
    for (let i = 0; i < 8; i++) expect(read('head', 8, {}, 130, 850)).toBe('settling')
    const next = fixture()
    for (let i = 0; i < 9; i++) expect(next.read('eyes', 8, {}, 100, 900)).toBe('settling')
  })

  it('requires at least four stable eyes-phase frames spanning half a second', () => {
    const { read } = fixture()
    expect(read('eyes', 0, {}, 0)).toBe('settling')
    expect(read('eyes', 0, {}, MAX_FRAME_GAP_MS)).toBe('settling')
    expect(read('eyes', 0, {}, MAX_FRAME_GAP_MS)).toBe('settling')
    expect(read('eyes', 0, {}, 1)).toBe('ready')
    const shorter = fixture()
    for (let n = 0; n < 10; n++) expect(shorter.read('eyes', 3, {}, 50)).toBe('settling')
    expect(shorter.read('eyes', 3, {}, 50)).toBe('ready')
  })

  it.each(['yawDeg', 'smoothedYawDeg', 'pitchDeg', 'smoothedPitchDeg'] as const)(
    'drops the reference if %s diverges before the head cue', key => {
      const { read, prepare } = fixture()
      prepare()
      expect(read('eyes', 0, { [key]: 3 })).toBe('settling')
      for (let n = 0; n < 15; n++) expect(read('head', 8)).toBe('settling')
    },
  )

  it('cannot credit early motion or establish a reference under the head cue', () => {
    const { read, prepare, hold } = fixture()
    for (const yaw of [0, 0, 0, 0, 0, 0, 5, 7, 7, 7, 7, 7]) expect(read('head', yaw)).toBe('settling')
    prepare(3)
    for (let n = 4; n <= 14; n++) expect(read('eyes', n)).not.toBe('seen')
    expect(hold(14)).toBe('settling')
    prepare(14)
    expect(hold(14)).toBe('ready')
    expect(hold(5)).toBe('seen')
  })

  it.each([-1, 1])('recognizes a stable displacement of sign %i exactly once until interrupted', sign => {
    const { detector, read, prepare } = fixture()
    prepare(-8)
    const to = -8 + sign * 7
    expect(read('head', to)).toBe('ready')
    for (let i = 0; i < 3; i++) expect(read('head', to)).toBe('moving')
    expect(read('head', to)).toBe('seen')
    expect(read('head', -8)).toBe('seen')
    expect(read('eyes', 0)).toBe('seen')
    detector.interrupt()
    expect(read('head', to)).toBe('settling')
  })

  it('keeps start and endpoint on a continuous arc at the ±180° boundary', () => {
    const { read, hold } = fixture()
    for (const yaw of [179, -179, 179, -179, 179]) expect(read('eyes', yaw)).toBe('settling')
    expect(read('eyes', -179)).toBe('ready')
    expect(hold(-179)).toBe('ready')
    expect(hold(173)).toBe('seen')
    const other = fixture()
    other.prepare(175)
    for (const yaw of [179, -179, 179, -179]) expect(other.read('head', yaw)).not.toBe('seen')
    expect(other.read('head', 179)).toBe('seen')
  })

  it('rejects adjacent drift, spikes, transient returns and raw/filter disagreement', () => {
    const { read, prepare, hold } = fixture()
    for (let i = 0; i < 12; i++) expect(read('eyes', i)).toBe('settling')
    prepare()
    for (const yaw of [10, 0, 0, 2, 3, 0, -10, -10, -10, -10, 0, 9, 9, 0]) {
      expect(read('head', yaw)).not.toBe('seen')
    }
    for (const smoothedYawDeg of [0, 0, 0, 0, 1, 2, 3, 5, 5, 5, 5, 5, 5]) {
      expect(read('head', 10, { smoothedYawDeg })).not.toBe('seen')
    }
    for (let i = 6; i <= 20; i++) expect(read('head', i)).not.toBe('seen')
    expect(hold(0)).toBe('ready')
    expect(hold(8)).toBe('seen')
  })

  it.each([
    { pitchDeg: 7 }, { smoothedPitchDeg: -9 }, { yawDeg: NaN }, { smoothedPitchDeg: Infinity },
    { yawDeg: -181 }, { smoothedYawDeg: 181 }, { pitchDeg: -91 }, { smoothedPitchDeg: 95 },
    { timestampMs: NaN }, { timestampMs: -1 }, { yawDeg: 85 }, { smoothedYawDeg: -75 },
  ])('drops the partial shift on off-axis, invalid or discontinuous data %j', bad => {
    const { read, prepare, hold } = fixture()
    prepare()
    read('head', 7)
    expect(read('head', 7)).toBe('moving')
    expect(read('head', 7, bad)).toBe('settling')
    expect(hold(7)).toBe('settling')
    prepare()
    expect(hold(7)).toBe('seen')
  })

  it.each([0, -20, MAX_FRAME_GAP_MS + 1])('cannot bridge a %i ms time discontinuity', gap => {
    const { read, prepare, hold } = fixture()
    prepare()
    read('head', 8)
    read('head', 8)
    expect(read('head', 8, {}, gap)).toBe('settling')
    expect(hold(8)).toBe('settling')
  })

  it('discards unfinished movement on a face loss or a jump to the opposite side', () => {
    const { detector, read, prepare, hold } = fixture()
    prepare()
    read('head', 9)
    read('head', 9)
    detector.interrupt()
    expect(hold(9)).toBe('settling')
    prepare()
    read('head', 9)
    read('head', 9)
    expect(hold(-9)).toBe('settling')
  })
})

describe('vertical two-target head shift', () => {
  const pitch = (value: number) => ({ pitchDeg: value, smoothedPitchDeg: value })

  it.each([-1, 1])('uses settled pitch in direction %i and allows small yaw changes through ±180°', sign => {
    const { detector, read } = fixture('vertical')
    for (const yaw of [179, -179, 179, -179, 179]) expect(read('eyes', yaw, pitch(2))).toBe('settling')
    expect(read('eyes', -179, pitch(2))).toBe('ready')
    const to = 2 + sign * 9
    // A short overshoot should not be mistaken for the endpoint.
    expect(read('head', 179, pitch(to + sign * 4))).toBe('ready')
    for (const delta of [-1, 0, 1, 0]) expect(read('head', -179, pitch(to + delta))).toBe('moving')
    expect(detector.displacementDeg).toBeUndefined()
    expect(read('head', -179, pitch(to))).toBe('seen')
    expect(detector.displacementDeg).toBe(9)
    expect(read('head', -179, pitch(2))).toBe('seen')
    detector.interrupt()
    expect(detector.displacementDeg).toBeUndefined()
    expect(read('head', -179, pitch(to))).toBe('settling')
  })

  it('rejects yaw-only turns and loses the reference on diagonal movement', () => {
    for (const drift of [{ yawDeg: -5 }, { smoothedYawDeg: 5 }, { yawDeg: 6, smoothedYawDeg: 6 }]) {
      const { prepare, read, detector } = fixture('vertical')
      prepare()
      for (let n = 0; n < 8; n++) expect(read('head', 4)).toBe('ready')
      expect(read('head', 6)).toBe('settling')
      prepare()
      read('head', 0, pitch(8))
      expect(read('head', 0, { ...pitch(8), ...drift })).toBe('settling')
      for (let n = 0; n < 6; n++) expect(read('head', 0, pitch(8))).toBe('settling')
      expect(detector.displacementDeg).toBeUndefined()
    }
  })

  it('waits for the head cue and agreement of both pitch readings', () => {
    const { prepare, read, detector } = fixture('vertical')
    prepare()
    // The first nod was captured before the head cue at 850 ms.
    expect(read('head', 0, pitch(-7), 100, 850)).toBe('settling')
    for (let n = 0; n < 8; n++) expect(read('head', 0, pitch(-7))).toBe('settling')
    prepare()
    for (let n = 0; n < 8; n++) {
      expect(read('head', 0, { pitchDeg: 9, smoothedPitchDeg: 3 })).toBe('ready')
      expect(read('head', 0, { pitchDeg: 3, smoothedPitchDeg: 9 })).toBe('ready')
    }
    expect(detector.displacementDeg).toBeUndefined()
    read('head', 0, pitch(7))
    expect(read('head', 0, pitch(-7))).toBe('settling')
  })

  it.each([
    { pitchDeg: 60 }, { smoothedPitchDeg: 60 }, { pitchDeg: NaN }, { pitchDeg: -90 },
    { rollDeg: -51 }, { yawDeg: 60 }, { timestampMs: 1_200 },
  ])('does not cross a lost or discontinuous sample %j', bad => {
    const { prepare, read, detector } = fixture('vertical')
    prepare()
    read('head', 0, { ...pitch(8), rollDeg: 1 })
    expect(read('head', 0, { ...pitch(8), ...bad })).toBe('settling')
    for (let n = 0; n < 6; n++) expect(read('head', 0, pitch(8))).toBe('settling')
    expect(detector.displacementDeg).toBeUndefined()
  })
})

function rotation(yaw: number, pitch: number) {
  const y = yaw * Math.PI / 180, p = pitch * Math.PI / 180
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p)
  return { rows: 4, columns: 4, data: [
    cy, 0, -sy, 0, sy * sp, cp, cy * sp, 0, sy * cp, -sp, cy * cp, 0, 0, 0, 0, 1,
  ] }
}

describe.each([5, 8, 10, 15])('tracked shifts at %i fps', fps => {
  function run(pose: (t: number) => [number, number], axis?: MovementAxis) {
    const tracker = new MotionTracker()
    const detector = new ShiftDetector(axis)
    const stages = new Set<ShiftStage>()
    let firstSeen = Infinity
    for (let frame = 0; frame <= 8 * fps; frame++) {
      const t = frame / fps
      const sample = tracker.measure(rotation(...pose(t)), 1000 * t)
      if (!sample) continue
      const stage = detector.measure(sample, t < 4 ? 'eyes' : 'head')
      stages.add(stage)
      if (stage === 'seen') firstSeen = Math.min(t, firstSeen)
    }
    return { stages: [...stages], firstSeen, change: detector.displacementDeg }
  }

  it('detects gradual changes in pitch despite small background noise, only on the requested axis', () => {
    const rise = (t: number) => Math.min(1, Math.max(0, (t - 4.2) / 1.2))
    for (const sign of [-1, 1]) {
      const nod = run(t => [1 + .4 * Math.cos(t), sign * (8 - 16 * rise(t)) + .2 * Math.sin(4 * t)], 'vertical')
      expect(nod.stages).toEqual(['settling', 'ready', 'moving', 'seen'])
      expect(nod.firstSeen).toBeGreaterThan(5.4)
      expect(nod.firstSeen).toBeLessThan(7.5)
      expect(nod.change).toBeGreaterThan(14)
      expect(nod.change).toBeLessThan(17)
    }
    expect(run(t => [16 * rise(t), 1], 'vertical').firstSeen).toBe(Infinity)
    expect(run(t => [1, t === 5 ? 25 : 1], 'vertical').firstSeen).toBe(Infinity)
  })

  it('recognizes a gradual displacement after a stable endpoint, in either direction', () => {
    for (const sign of [1, -1]) {
      const turn = run(t => [sign * (8 - 16 * Math.min(1, Math.max(0, (t - 4.2) / 1.2))), 2])
      expect(turn.stages).toEqual(['settling', 'ready', 'moving', 'seen'])
      expect(turn.firstSeen).toBeGreaterThan(5.4)
      expect(turn.firstSeen).toBeLessThan(7)
    }
  })

  it('ignores nods, premature turns, brief peaks and a single noisy frame', () => {
    const rise = (t: number) => Math.min(1, Math.max(0, t))
    expect(run(t => [2, 10 * rise(t - 4)]).firstSeen).toBe(Infinity)
    expect(run(t => [8 * rise(t - 3), 0]).firstSeen).toBe(Infinity)
    expect(run(t => [12 * Math.max(0, 1 - Math.abs(t - 5)), 0]).firstSeen).toBe(Infinity)
    expect(run(t => [t === 5 ? 26 : 1, 0]).firstSeen).toBe(Infinity)
  })
})
