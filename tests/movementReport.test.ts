import { describe, expect, it } from 'vitest'
import { BLOCK_MS, FOCUS_MS } from '../src/session/clock'
import { initialSession, reduceSession, type Intent } from '../src/session/machine'
import { MovementRecorder, routineCounts } from '../src/session/movementReport'
import { skillInfo, skills, type Skill } from '../src/session/routine'
import { MotionTracker, type MotionSample } from '../src/vision/angles'

const origin = 25_000
const live = { type: 'tracking', status: 'live' } as const
const lost = { type: 'tracking', status: 'lost' } as const
const ready = { type: 'movement', moving: false, cycles: 0, stage: 'ready' } as const
type Action = Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent

// Use the same action clock as the session hook. Only the detector's inputs
// are scripted. The reducer owns the real boundaries, totals and outcome.
function practice(kind: 'horizontal' | 'vertical' | 'twoTargets' | readonly Skill[] = 'horizontal', camera = true) {
  let state = initialSession()
  const first = typeof kind === 'string' ? undefined : skillInfo[kind[0]]
  const recorder = new MovementRecorder(first?.axis ?? (kind === 'vertical' ? kind : 'horizontal'),
    first?.twoTargets ?? kind === 'twoTargets')

  function send(action: Action, ms = 0) {
    const intent = typeof action === 'string' ? { type: action } : action
    if (intent.type === 'tracking' && intent.status !== 'live') recorder.interrupt()
    state = reduceSession(state, { ...intent, now: origin + ms })
    if (!state.last) recorder.sync(state)
    return state
  }
  function frame(ms: number, yaw = 0, speed = 0, pitch = 0) {
    const sample: MotionSample = {
      timestampMs: origin + ms, yawDeg: yaw, smoothedYawDeg: yaw, pitchDeg: pitch, smoothedPitchDeg: pitch,
      faceCenterX: .412, faceCenterY: .514, filteredSpeedDps: speed, totalSpeedDps: speed,
      yawSpeedDps: speed, swayDeg: 0,
    }
    recorder.observe(sample)
  }
  function finish() {
    if (!state.last) throw new Error('Expected an accepted practice summary')
    return recorder.finish(state.last)
  }

  send('practice')
  if (typeof kind === 'string') {
    send('single')
    if (kind === 'twoTargets') send(kind)
  } else {
    send('selectRoutine')
    for (const skill of kind) send({ type: 'selectSkill', skill })
  }
  send('taught')
  send('clear')
  if (typeof kind === 'string' && kind !== 'twoTargets') send(kind)
  if (camera) {
    send('camera')
    send(live)
    frame(-100, 70)
  }
  send('start')
  return { recorder, send, frame, finish }
}

describe('guided routine reports', () => {
  it('keeps the four skills distinct and separates cumulative returns from picture shifts', () => {
    const { send, frame, finish } = practice(skills)
    for (const [i, skill] of skills.entries()) {
      const start = i * (BLOCK_MS + 5000)
      if (i) {
        frame(start - 500, 30)
        const waiting = send('startSkill', start - 200)
        expect(waiting).toMatchObject({ phase: 'cameraConnect', originMs: null, tracking: 'loading' })
        frame(start - 100, -30)
        expect(send(live, start)).toMatchObject({ phase: 'focus', tracking: 'live', liveSinceMs: origin + start })
      }
      const { twoTargets, axis } = skillInfo[skill]
      if (twoTargets) {
        send({ type: 'shiftStage', cue: 'sunEyes', stage: 'ready' }, start + 900)
        send('tick', start + 4000)
      }
      frame(start + 5100)
      frame(start + 5200, axis === 'horizontal' ? 4 : 0, 40, axis === 'vertical' ? 4 : 0)
      if (twoTargets) {
        send({ type: 'shiftStage', cue: 'sunHead', stage: 'seen', displacementDeg: 9 }, start + 5500)
        send('tick', start + 9000)
        send({ type: 'shiftStage', cue: 'leafEyes', stage: 'ready' }, start + 9900)
        send('tick', start + 13_000)
        if (skill === 'sideShift') send({ type: 'shiftStage', cue: 'leafHead', stage: 'seen' }, start + 15_000)
        send('tick', start + 18_000)
      } else {
        send({ ...ready, cycles: skill === 'turn' ? 3 : 5 }, start + 6000)
      }
      send('tick', start + BLOCK_MS)
      send('clear', start + BLOCK_MS + 3000)
    }
    const report = finish()
    expect(report).toMatchObject({
      routine: true, source: 'camera', focusMs: 76_000, losses: 0,
      summary: { activeSeconds: 120, trackedSeconds: 76, outcome: 'completed' },
      stats: { observedMs: 400, samples: 8 },
    })
    expect(report.summary).not.toHaveProperty('cycles')
    expect(report.summary).not.toHaveProperty('shifts')
    expect(report.rounds.map(r => r.skill)).toEqual(skills)
    expect(report.rounds.map(r => r.cycles)).toEqual([3, 2, 2, 1])
    expect(report.rounds.map(r => [r.stats.yaw?.span, r.stats.pitch?.span])).toEqual([[1, 0], [0, 1], [1, 0], [0, 1]])
    expect(report.rounds.map(r => r.observations?.leaf.state)).toEqual([undefined, undefined, 'seen', 'notSeen'])
    expect(routineCounts(report)).toEqual({ returns: 5, shifts: 3 })
  })

  it('does not count or label the next exercise until its separate start', () => {
    const { send, frame, finish } = practice(['nod', 'verticalShift'])
    frame(100)
    frame(200)
    send('tick', BLOCK_MS)
    expect(send('clear', BLOCK_MS + 1000).phase).toBe('nextSkill')
    frame(BLOCK_MS + 1200, 120)
    send('unwell', BLOCK_MS + 20_000)
    const report = finish()
    expect(report.rounds).toMatchObject([{ skill: 'nod', cycles: 0, stats: { samples: 2 } }])
    expect(report.summary).toMatchObject({ activeSeconds: 30, outcome: 'unwell' })
    expect(routineCounts(report)).toEqual({ returns: 0 })
  })

  it('keeps the completed round alone when stopping while the camera reconnects', () => {
    const { send, frame, finish } = practice(['turn', 'sideShift'])
    frame(100)
    frame(200, 4)
    send('tick', BLOCK_MS)
    send('clear', BLOCK_MS + 1000)
    const waiting = send('startSkill', BLOCK_MS + 2000)
    expect(waiting.phase).toBe('cameraConnect')
    frame(BLOCK_MS + 2100, -60)
    expect(send('tick', BLOCK_MS + 9000)).toBe(waiting)
    send('restNow', BLOCK_MS + 10_000)
    const report = finish()
    expect(report.rounds).toMatchObject([{ skill: 'turn', source: 'camera', stats: { samples: 2 } }])
    expect(report.summary).toMatchObject({ activeSeconds: 30, trackedSeconds: 20, outcome: 'stopped' })
    expect(report.losses).toBe(0)
  })

  it('preserves a measured zero but leaves the later timer-only exercise unmeasured', () => {
    const { send, frame, finish } = practice(['turn', 'sideShift'])
    frame(100)
    frame(200)
    send('tick', BLOCK_MS)
    send('clear', BLOCK_MS + 1000)
    send('cameraOff', BLOCK_MS + 2000)
    send('startSkill', BLOCK_MS + 3000)
    frame(BLOCK_MS + 3100)
    frame(BLOCK_MS + 3200, 30)
    send('tick', 2 * BLOCK_MS + 3000)
    send('clear', 2 * BLOCK_MS + 4000)
    const report = finish()
    expect(report.source).toBe('mixed')
    expect(report.rounds).toMatchObject([
      { skill: 'turn', source: 'camera', stats: { observedMs: 100 } },
      { skill: 'sideShift', source: 'timer', stats: { observedMs: 0 } },
    ])
    expect(report.rounds[1].observations).toBeUndefined()
    expect(routineCounts(report)).toEqual({ returns: 0 })
  })

  it.each([true, false])('leaves counts empty without a usable interval, camera %s', camera => {
    const { send, frame, finish } = practice(['verticalShift'], camera)
    frame(100)
    send('tick', BLOCK_MS)
    send('clear', BLOCK_MS + 500)
    const report = finish()
    expect(report.rounds).toMatchObject([{ skill: 'verticalShift', source: camera ? 'camera' : 'timer' }])
    expect(report.summary).toMatchObject({ activeSeconds: 30, outcome: 'completed' })
    expect(routineCounts(report)).toEqual({})
  })

  it('distinguishes an observed zero in a shift-only plan from a prompt never reached', () => {
    const { send, frame, finish } = practice(['verticalShift'])
    send({ type: 'shiftStage', cue: 'sunEyes', stage: 'ready' }, 900)
    send('tick', 4000)
    frame(4100)
    frame(4200)
    send('restNow', 5500)
    const report = finish()
    expect(report.rounds[0].observations).toEqual({ sun: { state: 'notSeen' }, leaf: { state: 'notPrompted' } })
    expect(routineCounts(report)).toEqual({ shifts: 0 })
  })
})

describe('practice movement reports', () => {
  it('counts pose breaks but excludes their intervals from speed and range', () => {
    const { send, frame, finish } = practice()
    frame(0)
    frame(100)
    frame(200, 90, 900)
    frame(300, 0, 900)
    frame(400)
    send('home', 550)
    const report = finish()
    expect(report).toMatchObject({
      source: 'camera', poseBreaks: 2,
      stats: { samples: 5, observedMs: 200, mean3dSpeed: 0, peakSpeed: 0, yaw: { span: 0 } },
    })
    expect(report.rounds[0].poseBreaks).toBe(2)
    expect(report.rounds[0].stats).toEqual(report.stats)
  })

  it('preserves the shortest arc and separates a time gap from a pose break', () => {
    const { send, frame, finish } = practice()
    frame(0, 179)
    frame(100, -179)
    frame(400, 0)
    frame(500, 0)
    send('home', 600)
    expect(finish()).toMatchObject({ poseBreaks: 0, stats: { observedMs: 200, peakSpeed: 5, yaw: { span: .5 } } })
  })

  it('distinguishes missing evidence from measured stillness at check-in', () => {
    const { recorder, send, frame } = practice('twoTargets')
    expect(recorder.roundMeasured).toBe(false)
    frame(100)
    expect(recorder.roundMeasured).toBe(false)
    frame(200)
    send('tick', BLOCK_MS)
    expect(recorder.roundMeasured).toBe(true)
    expect(send('clear', BLOCK_MS + 500).phase).toBe('cameraConnect')
    frame(BLOCK_MS + 700, 60)
    // The preceding round remains the last measured round until focus starts.
    expect(recorder.roundMeasured).toBe(true)
    expect(send(live, BLOCK_MS + 1000).phase).toBe('focus')
    expect(recorder.roundMeasured).toBe(false)
    frame(BLOCK_MS + 1100)
    expect(recorder.roundMeasured).toBe(false)
    frame(BLOCK_MS + 1200)
    expect(recorder.roundMeasured).toBe(true)
  })

  it('retains the accepted cue measurement through loss and leaves the next cue unprompted', () => {
    const { send, frame, finish } = practice('twoTargets')
    frame(100)
    frame(200)
    send({ type: 'shiftStage', cue: 'sunEyes', stage: 'ready' }, 900)
    send('tick', 4000)
    send({ type: 'shiftStage', cue: 'sunHead', stage: 'seen', displacementDeg: 11.2 }, 5800)
    send({ type: 'shiftStage', cue: 'sunHead', stage: 'seen', displacementDeg: 15 }, 6000)
    send(lost, 6200)
    send({ type: 'shiftStage', cue: 'leafHead', stage: 'seen', displacementDeg: 11 }, 6600)
    send('home', 8900)
    const round = finish().rounds[0]
    expect(round.cycles).toBe(1)
    expect(round.observations).toEqual({ sun: { state: 'seen', displacementDeg: 11.2 }, leaf: { state: 'notPrompted' } })
  })

  it('restarts smoothing at the first focus frame, excluding motion in the preview', () => {
    const { recorder, send, finish } = practice()
    const tracker = new MotionTracker()
    for (let ms = -1000; ms <= 2000; ms += 100) {
      const angle = ms < 0 ? Math.PI / 6 : 0
      const c = Math.cos(angle), s = Math.sin(angle)
      const sample = tracker.measure({
        rows: 4, columns: 4,
        data: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1],
      }, origin + ms)
      if (!ms) expect(sample?.smoothedYawDeg).toBeCloseTo(22.5)
      if (sample) recorder.observe(sample)
    }
    send('home', 2200)
    expect(finish().stats).toMatchObject({
      meanSpeed: 0, peakSpeed: 0, yaw: { span: 0 }, meanSpread: 0, mean3dSpeed: 0, observedMs: 2000,
    })
  })

  it('rejects late preview frames, scheduled rest and check-in time even when the clock tick lags', () => {
    const { send, frame, finish } = practice('vertical')
    frame(-1, 50)
    frame(0, 0)
    frame(100, 1, 10)
    frame(FOCUS_MS - 100, 20)
    frame(FOCUS_MS - 50, 21, 20)
    frame(FOCUS_MS, 80, 900)
    frame(FOCUS_MS + 100, 81, 900)
    send('tick', 24_000)
    frame(24_120, -80)
    send('tick', BLOCK_MS)
    frame(32_000, 60)
    const end = send('restNow', 120_000)
    const report = finish()
    expect(report.summary).toBe(end.last)
    expect(report).toMatchObject({
      axis: 'vertical', twoTargets: false, focusMs: FOCUS_MS, cameraUsed: true,
      summary: { activeSeconds: 30, outcome: 'stopped', trackedSeconds: 20 },
      stats: { samples: 4, observedMs: 150, yaw: { span: .25 }, peakSpeed: expect.closeTo((1 - .75 ** .5) * 20, 5) },
    })
    expect(report.rounds).toHaveLength(1)
    expect(report.rounds[0].stats).toEqual(report.stats)
  })

  it('totals four rounds of shifts separately from rests and individual answers', () => {
    const { send, frame, finish } = practice('twoTargets')
    for (let i = 0; i < 4; i++) {
      const start = i * (BLOCK_MS + 5200)
      if (i) {
        frame(start - 180, 50)
        send(live, start)
        frame(start - 100, 80)
      }
      send({ type: 'shiftStage', cue: 'sunEyes', stage: 'ready' }, start + 900)
      send('tick', start + 4000)
      frame(start + 5200, 20 * i)
      frame(start + 5300, 20 * i + i + 1, 10 * (i + 1))
      send({ type: 'shiftStage', cue: 'sunHead', stage: 'seen' }, start + 5500)
      send('tick', start + 9000)
      send({ type: 'shiftStage', cue: 'leafEyes', stage: 'ready' }, start + 9900)
      send('tick', start + 13_000)
      if (i % 2 === 0) send({ type: 'shiftStage', cue: 'leafHead', stage: 'seen' }, start + 15_000)
      send('tick', start + 18_000)
      frame(start + 18_100, -70)
      send('tick', start + BLOCK_MS)
      send('clear', start + BLOCK_MS + 5000)
    }
    const report = finish()
    expect(report).toMatchObject({
      axis: 'horizontal', twoTargets: true, focusMs: 72_000, losses: 0, pauses: 0, earlyRests: 0,
      summary: { shifts: true, activeSeconds: 120, trackedSeconds: 72, cycles: 6, outcome: 'completed' },
      stats: { samples: 8, observedMs: 400, meanSpeed: 6.25, peakSpeed: 10, yaw: { span: 1 } },
    })
    expect(report.rounds.map(r => r.cycles)).toEqual([2, 1, 2, 1])
    expect(report.rounds.map(r => r.stats.peakSpeed)).toEqual([2.5, 5, 7.5, 10])
    expect(report.rounds.map(r => r.index)).toEqual([0, 1, 2, 3])
    expect(JSON.stringify(report)).not.toMatch(/timestampMs|faceCenter|yawDeg|clearRounds|pairs|landmark|mesh/i)
  })

  it('excludes the whole rest prompt across a camera loss and a fresh centre cue', () => {
    const { send, frame, finish } = practice()
    frame(500, 1)
    frame(600, 3)
    send(lost, 1000)
    send(live, 1200)
    send(ready, 2000)
    frame(2200, 80)
    expect(send('tick', 6300).turn?.cue).toBe('findCentre')
    frame(6299, 90)
    frame(6400, -10)
    frame(6500, -14)
    send(lost, 7800)
    send(lost, 8000)
    send(live, 8500)
    frame(8600, 60)
    send('unwell', 10_000)
    expect(finish()).toMatchObject({
      losses: 2, focusMs: 2500, earlyRests: 0, summary: { outcome: 'unwell', activeSeconds: 10 },
      stats: { observedMs: 200, samples: 4, yaw: { span: 1 } },
    })
  })

  it('does not count loss in a scheduled rest when a camera callback beats the next tick', () => {
    const { send, finish } = practice()
    send(lost, FOCUS_MS + 100)
    send('restNow', FOCUS_MS + 500)
    expect(finish()).toMatchObject({ losses: 0, focusMs: FOCUS_MS })
  })

  it('stops accepting frames immediately, before a camera interruption commits', () => {
    const { send, recorder, frame, finish } = practice()
    frame(0)
    frame(80, 1)
    recorder.interrupt()
    frame(100, 60, 900)
    send({ type: 'tracking', status: 'timed' }, 120)
    frame(160, 70)
    send('home', 1000)
    expect(finish()).toMatchObject({
      cameraUsed: true, losses: 1, focusMs: 120,
      stats: { samples: 2, observedMs: 80, yaw: { span: expect.closeTo(1 - .75 ** .8, 5) } },
    })
  })

  it('attributes cumulative returns, slower cues and an early rest only to the rounds that earned them', () => {
    const { send, frame, finish } = practice()
    send('coaching', 100)
    send({ ...ready, cycles: 2, pairs: 1 }, 6000)
    send('slower', 6300)
    frame(7800, 10)
    frame(7900, 11)
    send('earlyRest', 8000)
    frame(8050, 70)
    send('tick', 15_000)
    send('tick', BLOCK_MS)
    expect(send('clear', 42_000)).toMatchObject({ phase: 'cameraConnect', trackedMs: 8000 })
    send(live, 42_200)
    send({ ...ready, cycles: 3, pairs: 1 }, 47_000)
    send('blur', 47_150)
    const report = finish()
    expect(report).toMatchObject({
      earlyRests: 1, focusMs: 12_950, stats: { samples: 2, observedMs: 100 },
      summary: { activeSeconds: 34.95, trackedSeconds: 12.95, cycles: 3, slowerCueCount: 1, outcome: 'stopped' },
    })
    expect(report.rounds).toMatchObject([
      { earlyRest: true, cycles: 2, slowerCueCount: 1, focusMs: 8000 },
      { earlyRest: false, cycles: 1, slowerCueCount: 0, focusMs: 4950 },
    ])
  })

  it.each(['horizontal', 'twoTargets'] as const)('handles hiding, pause and camera resumption in %s', kind => {
    const { send, frame, finish } = practice(kind)
    frame(850, -5)
    frame(950, -4)
    send('hidden', 1000)
    send('pause', 1100)
    frame(1200, 60)
    send('resume', 11_000)
    send(live, 11_050)
    frame(11_020, 60)
    frame(11_100, 35)
    frame(11_200, 37)
    send('home', 12_000)
    const report = finish()
    expect(report).toMatchObject({ pauses: 1, losses: 0, summary: { activeSeconds: 2 } })
    if (kind === 'twoTargets') {
      expect(report).toMatchObject({ focusMs: 1000, stats: { samples: 2, observedMs: 100, yaw: { span: .25 } } })
    } else {
      expect(report).toMatchObject({ focusMs: 2000, stats: { samples: 4, observedMs: 200, yaw: { span: .5 } } })
    }
  })

  it('keeps timed guidance distinct from camera input and never fills it with demo measurements', () => {
    const { send, frame, recorder, finish } = practice('twoTargets', false)
    frame(100)
    frame(200, 60)
    for (const ms of [4000, 9000, 13_000, 18_000]) send('tick', ms)
    send('demo', 19_000)
    recorder.sync(send(live, 19_050))
    frame(19_100, 30)
    frame(19_200, 50)
    const report = finish()
    expect(report).toMatchObject({
      cameraUsed: false, losses: 0, focusMs: 18_000,
      summary: { activeSeconds: 19, trackedSeconds: 0, outcome: 'stopped' },
      stats: { samples: 0, observedMs: 0, yaw: null, pitch: null, roll: null, peakSpeed: null },
    })
    expect(report.summary).not.toHaveProperty('cycles')
  })
})
