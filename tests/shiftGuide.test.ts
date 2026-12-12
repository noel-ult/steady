import { describe, expect, it } from 'vitest'
import { BLOCK_MS, FOCUS_MS, PRACTICE_MS } from '../src/session/clock'
import { initialSession, reduceSession, type Intent } from '../src/session/machine'
import { beginShifts, guideShifts, restShifts, type ShiftCue, type ShiftGuide } from '../src/session/shiftGuide'
import type { ShiftStage } from '../src/vision/shiftDetector'
import { nextSessionTick } from '../src/session/turnGuide'

describe('two-target cue timing', () => {
  it.each(['sunEyes', 'leafEyes'] as const)('waits for narration and a stable reference during %s', cue => {
    const since = BLOCK_MS + (cue === 'sunEyes' ? 0 : 9000)
    const eyes = { ...beginShifts(since), cue }
    const ready: ShiftGuide = { ...eyes, stage: 'ready' }
    expect(guideShifts(ready, since + 3999, true)).toEqual(ready)
    expect(guideShifts(ready, since + 4000, true)).toEqual({
      cue: cue === 'sunEyes' ? 'sunHead' : 'leafHead', since: since + 4000, stage: 'ready',
    })
    expect(guideShifts(eyes, since + 5999, true)).toEqual(eyes)
    const rest = guideShifts(eyes, since + 6000, true)
    expect(rest).toEqual(restShifts(since + 6000))
    expect(guideShifts(rest, since + 10_000, false)).toEqual(rest)
  })

  it('needs an observed first shift and enough time to introduce the second target', () => {
    const first: ShiftGuide = { cue: 'sunHead', stage: 'moving', since: 4000 }
    const seen: ShiftGuide = { ...first, stage: 'seen' }
    expect(guideShifts(first, 9000, true)).toEqual(first)
    expect(guideShifts(seen, 8999, true)).toEqual(seen)
    expect(guideShifts(seen, 10_500, true)).toEqual({ cue: 'leafEyes', stage: 'settling', since: 10_500 })
    for (const state of [first, seen]) expect(guideShifts(state, 10_501, true)).toEqual(restShifts(10_501))
  })

  it('never compresses the next head prompt to catch up after a late timer', () => {
    const eyes: ShiftGuide = { cue: 'leafEyes', stage: 'ready', since: 10_000 }
    for (const measured of [true, false]) {
      expect(guideShifts(eyes, 15_000, measured).cue).toBe('leafHead')
      expect(guideShifts(eyes, 15_001, measured)).toEqual(restShifts(15_001))
    }
  })
})

const live = { type: 'tracking', status: 'live' } as const
function reading(cue: ShiftCue, stage: ShiftStage) {
  return { type: 'shiftStage', cue, stage } as const
}

function session() {
  let state = initialSession()
  return (action: Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent, now = 0) => {
    const intent = typeof action === 'string' ? { type: action } : action
    state = reduceSession(state, { ...intent, now })
    return state
  }
}

function start(camera = true) {
  const go = session()
  for (const action of ['practice', 'single', 'twoTargets', 'taught', 'clear'] as const) go(action)
  if (camera) {
    go('camera')
    go(live)
  }
  const started = go('start')
  expect(started).toMatchObject({ phase: 'focus', tracking: camera ? 'live' : 'timed', shift: beginShifts(0) })
  expect(started.turn).toBeUndefined()
  return go
}

function firstHead() {
  const go = start()
  go(reading('sunEyes', 'ready'), 800)
  expect(go('tick', 4000).shift?.cue).toBe('sunHead')
  return go
}

describe('two-target sessions', () => {
  it('can re-acquire the first reference after a startup gap without restarting the round', () => {
    const go = start()
    go(reading('sunEyes', 'ready'), 600)
    expect(go({ type: 'tracking', status: 'lost' }, 850).shift).toEqual(beginShifts(0))
    go(live, 1300)
    expect(go('tick', 4000).shift).toEqual(beginShifts(0))
    go(reading('sunEyes', 'ready'), 4400)
    expect(go('tick', 5000).shift).toMatchObject({ cue: 'sunHead', since: 5000 })
  })

  it('does not give head cues without a fresh reference or after a disconnect during startup', () => {
    const go = start()
    go({ type: 'tracking', status: 'lost' }, 850)
    go(live, 900)
    expect(go('tick', 6000).shift?.cue).toBe('restHead')
    const other = start()
    expect(other({ type: 'tracking', status: 'timed' }, 300).shift?.cue).toBe('restHead')
    const late = start()
    expect(late({ type: 'tracking', status: 'lost' }, 4000).shift?.cue).toBe('restHead')
  })

  it('keeps a resting prompt free from pace cues even when a tracking callback beats the timer', () => {
    const go = start()
    go('coaching')
    expect(go('slower', 6100)).toMatchObject({ cueCount: 0, shift: { cue: 'restHead' } })
    expect(go('earlyRest', 8100)).toMatchObject({ cueCount: 0, phase: 'focus', earlyRest: false })
  })

  it('allows full narration without dropping the last instruction on a slightly late clock', () => {
    const go = start(false)
    let state = go('tick', 0)
    const changes = new Set<string>()
    let i = 0
    while (state.shift && i < 32) {
      changes.add(state.shift.cue)
      const next = nextSessionTick(state.elapsedMs, state.turn, state.shift)
      const jitter = [12, 7, 3, 12, 7, 3][i++ % 6]
      state = go('tick', next + jitter)
    }
    expect([...changes]).toEqual(['sunEyes', 'sunHead', 'leafEyes', 'leafHead', 'restHead'])
    expect(state.phase).toBe('rest')
  })
  it('switches targets at welcome, shows one lesson and keeps both readiness steps', () => {
    const go = session()
    expect(go('twoTargets').twoTargets).toBeFalsy()
    go('practice')
    go('single')
    go('camera')
    go(live)
    expect(go('twoTargets')).toMatchObject({ twoTargets: true, camera: false, tracking: 'off' })
    expect(go('watch')).toMatchObject({ phase: 'example', lesson: 'watchTurn' })
    expect(go('oneTarget').twoTargets).toBe(true)
    expect(go('nextExample').lesson).toBe('watchEnd')
    expect(go('rewatch').lesson).toBe('watchTurn')
    expect(go('nextExample').lesson).toBe('watchEnd')
    expect(go('start').phase).toBe('example')
    expect(go('taught').phase).toBe('target')
    expect(go('start').phase).toBe('target')
    expect(go('clear')).toMatchObject({ phase: 'prepare', axis: 'horizontal', clearRounds: 0 })
    expect(go('vertical').axis).toBe('horizontal')
    expect(go('coachBack')).toMatchObject({ phase: 'target', twoTargets: true })
    expect(go('coachBack')).toMatchObject({ phase: 'example', lesson: 'watchEnd', twoTargets: true })
    expect(go('coachBack').phase).toBe('welcome')
    expect(go('oneTarget').twoTargets).toBeFalsy()
    go('watch')
    expect(go('nextExample').lesson).toBe('watchNod')
  })

  it('records each observed head shift once and asks for clarity before every new round', () => {
    const go = start()
    for (let round = 0; round < PRACTICE_MS / BLOCK_MS; round++) {
      // Five seconds at check-in, then 200 ms waiting for fresh tracking.
      const time = round * (BLOCK_MS + 5200)
      const before = round * 2
      if (round) {
        expect(go(reading('sunEyes', 'ready'), time - 100).shift).toBeUndefined()
        expect(go(live, time)).toMatchObject({
          phase: 'focus', tracking: 'live', liveSinceMs: time, shift: beginShifts(round * BLOCK_MS),
        })
      }
      go(reading('sunEyes', 'ready'), time + 1000)
      expect(go('tick', time + 4000).shift?.cue).toBe('sunHead')
      go(reading('sunHead', 'moving'), time + 5200)
      expect(go(reading('sunHead', 'seen'), time + 6000).cycles).toBe(before + 1)
      go(reading('sunHead', 'moving'), time + 6200)
      expect(go(reading('sunHead', 'seen'), time + 6400).cycles).toBe(before + 1)
      expect(go('tick', time + 9000).shift).toEqual({
        cue: 'leafEyes', since: round * BLOCK_MS + 9000, stage: 'settling',
      })
      go(reading('leafEyes', 'ready'), time + 10_000)
      expect(go('tick', time + 13_000).shift?.cue).toBe('leafHead')
      expect(go(reading('leafHead', 'seen'), time + 15_000)).toMatchObject({ cycles: before + 2, pairs: 0 })
      expect(go('tick', time + 18_000).shift?.cue).toBe('restHead')
      const rest = go('tick', time + FOCUS_MS)
      expect(rest).toMatchObject({ phase: 'rest', tracking: 'off', liveSinceMs: null, trackedMs: (round + 1) * 18_000 })
      expect(go(live, time + FOCUS_MS + 100)).toBe(rest)
      const check = go('tick', time + BLOCK_MS)
      expect(check).toMatchObject({ phase: 'clarity', clearRounds: round, tracking: 'off' })
      expect(go('tick', time + BLOCK_MS + 4000)).toBe(check)
      const next = go('clear', time + BLOCK_MS + 5000)
      if ((round + 1) * BLOCK_MS === PRACTICE_MS) {
        expect(next).toMatchObject({ phase: 'done', clearRounds: 4, camera: false, tracking: 'off' })
        expect(next.last).toMatchObject({ shifts: true, cycles: 8, outcome: 'completed', activeSeconds: 120, trackedSeconds: 72 })
        expect(next.last).not.toHaveProperty('pairs')
      } else {
        expect(next).toMatchObject({
          phase: 'cameraConnect', tracking: 'loading', elapsedMs: (round + 1) * BLOCK_MS, originMs: null, shift: undefined,
        })
      }
    }
  })

  it('gives timed directions without recording observations or single-target prompts', () => {
    const go = start(false)
    const timeline = [
      [4000, 'sunHead'], [9000, 'leafEyes'], [10_000, 'leafEyes'], [13_000, 'leafHead'], [18_000, 'restHead'],
    ] as const
    for (const [ms, cue] of timeline) {
      const state = go('tick', ms)
      expect(state.shift?.cue).toBe(cue)
      expect(state.secondCue).toBeUndefined()
      if (cue !== 'restHead') expect(go(reading(cue, 'seen'), ms + 500).cycles).toBe(0)
    }
    const end = go('restNow', FOCUS_MS)
    expect(end.last).toMatchObject({ shifts: true, trackedSeconds: 0, outcome: 'stopped' })
    expect(end.last).not.toHaveProperty('cycles')
  })

  it('withdraws a pending head cue when the starting pose is lost and never infers a shift from time', () => {
    const go = start()
    go(reading('sunEyes', 'ready'), 800)
    go(reading('sunEyes', 'settling'), 3800)
    expect(go('tick', 4000).shift).toEqual(beginShifts(0))
    expect(go('tick', 6000).shift).toEqual(restShifts(6000))
    go(reading('sunEyes', 'ready'), 6500)
    expect(go('tick', 9000).shift?.cue).toBe('restHead')
    expect(go('tick', BLOCK_MS).phase).toBe('clarity')
    expect(go('restNow', 32_000).last).toMatchObject({ shifts: true, cycles: 0, activeSeconds: 30, trackedSeconds: 6 })
  })

  it('rejects wrong cues, eye-only observations, old timestamps and single-target readings', () => {
    const go = start()
    go('oneTarget')
    go(reading('sunEyes', 'seen'), 400)
    go(reading('sunEyes', 'moving'), 500)
    go(reading('sunEyes', 'ready'), 800)
    go(reading('sunHead', 'seen'), 2000)
    go('tick', 4000)
    go(reading('sunHead', 'seen'), 3900)
    go(reading('sunHead', 'seen'), NaN)
    go(reading('leafHead', 'seen'), 4500)
    go({ type: 'movement', cycles: 10, pairs: 5, moving: true }, 5000)
    expect(go('tick', 6000)).toMatchObject({
      twoTargets: true, shift: { cue: 'sunHead', stage: 'ready' }, cycles: 0, pairs: 0,
    })
    expect(go(reading('sunHead', 'seen'), FOCUS_MS)).toMatchObject({ phase: 'rest', cycles: 0 })
    expect(go(reading('sunHead', 'seen'), FOCUS_MS + 100).cycles).toBe(0)
    go('tick', BLOCK_MS)
    go('clear', 36_000)
    go(live, 36_200)
    go(reading('sunEyes', 'ready'), 37_000)
    expect(go('tick', 40_000).shift?.cue).toBe('sunEyes')
    expect(go('tick', 40_200).shift?.cue).toBe('sunHead')
    expect(go(reading('sunHead', 'seen'), 6000).cycles).toBe(0)
    expect(go(reading('sunHead', 'seen'), 41_000).cycles).toBe(1)
  })

  it.each(['lost', 'timed', 'settling', 'slower'] as const)('rests for the rest of the round after %s', cause => {
    const go = firstHead()
    go('coaching', 4200)
    go(reading('sunHead', 'moving'), 4500)
    if (cause === 'slower') go('slower', 5000)
    else if (cause === 'settling') go(reading('sunHead', 'settling'), 5000)
    else go({ type: 'tracking', status: cause }, 5000)
    go(live, 5500)
    go(reading('sunHead', 'seen'), 6000)
    for (const ms of [9000, 13_000, 19_000]) {
      expect(go('tick', ms)).toMatchObject({ cycles: 0, phase: 'focus', shift: { cue: 'restHead' } })
    }
    expect(go('tick', BLOCK_MS).phase).toBe('clarity')
    const next = go('clear', 34_000)
    expect(next.shift).toBeUndefined()
    if (cause === 'timed') {
      expect(next).toMatchObject({ phase: 'nextSkill', camera: false, originMs: null })
      const retry = go('retryCamera', 35_000)
      expect(retry).toMatchObject({ phase: 'nextSkill', camera: true, tracking: 'loading' })
      expect(go('startSkill', 35_200)).toBe(retry)
      expect(go(live, 35_500)).toMatchObject({ phase: 'nextSkill', tracking: 'live', originMs: null })
      expect(go('startSkill', 36_000).shift).toEqual(beginShifts(BLOCK_MS))
    } else {
      expect(next).toMatchObject({ phase: 'cameraConnect', tracking: 'loading', originMs: null })
      expect(go(live, 36_000).shift).toEqual(beginShifts(BLOCK_MS))
    }
  })

  it.each(['pause', 'hidden'] as const)('discards a partial shift across %s and resume', action => {
    const go = firstHead()
    go(reading('sunHead', 'moving'), 4600)
    expect(go(action, 5000)).toMatchObject({ paused: true, tracking: 'off' })
    expect(go(reading('sunHead', 'seen'), 5100).cycles).toBe(0)
    expect(go('resume', 15_000)).toMatchObject({ paused: false, elapsedMs: 5000, shift: { cue: 'restHead' } })
    go(live, 15_100)
    expect(go(reading('sunHead', 'seen'), 16_000).cycles).toBe(0)
    expect(go('tick', 25_000).shift?.cue).toBe('restHead')
    expect(go('tick', 40_000).phase).toBe('clarity')
  })

  it('keeps an early rest through the check-in and stops immediately on feeling unwell', () => {
    const go = firstHead()
    go('coaching', 4200)
    go(reading('sunHead', 'seen'), 6000)
    const breakTime = go('earlyRest', 6500)
    expect(breakTime).toMatchObject({ phase: 'rest', earlyRest: true, cycles: 1, tracking: 'off', trackedMs: 6500 })
    expect(breakTime.shift).toBeUndefined()
    expect(go('tick', 9000).phase).toBe('rest')
    expect(go('tick', BLOCK_MS).phase).toBe('clarity')
    const stopped = go('unwell', 31_000)
    expect(stopped).toMatchObject({
      phase: 'unwell', camera: false, last: { shifts: true, cycles: 1, outcome: 'unwell', trackedSeconds: 6.5 },
    })
    expect(go(reading('leafHead', 'seen'), 32_000)).toBe(stopped)
  })

  it('keeps single-target camera counts and their summary separate', () => {
    const go = session()
    for (const step of ['practice', 'single', 'twoTargets', 'oneTarget', 'taught', 'clear', 'vertical', 'camera'] as const) go(step)
    go(live)
    expect(go('start').shift).toBeUndefined()
    expect(go(reading('sunHead', 'seen'), 5000).cycles).toBe(0)
    go({ type: 'movement', cycles: 2, pairs: 1, moving: false }, 6000)
    const end = go('restNow', 7000)
    expect(end.last?.cycles).toBe(2)
    expect(end.last).not.toHaveProperty('shifts')
  })
})
