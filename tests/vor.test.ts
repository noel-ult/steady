import { describe, expect, it } from 'vitest'
import { cueFor } from '../src/accessibility/useGuidance'
import { BLOCK_MS, FOCUS_MS, PRACTICE_MS } from '../src/session/clock'
import { initialSession, isRunning, reduceSession, type Intent } from '../src/session/machine'

function practice() {
  let s = initialSession()
  return (action: Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent, now = 0) => {
    const intent = typeof action === 'string' ? { type: action } : action
    s = reduceSession(s, { ...intent, now })
    return s
  }
}

function start(camera = false) {
  const go = practice()
  for (const step of ['practice', 'single', 'watch', 'taught', 'clear', 'horizontal'] as const) go(step)
  if (camera) {
    go('camera')
    go({ type: 'tracking', status: 'live' })
  }
  go('start')
  return go
}

describe('Steady vision', () => {
  it('has a direct watch-only route from the welcome screen, releasing the mirror', () => {
    const go = practice()
    expect(cueFor(go('practice'))).toBe('activitiesIntro')
    expect(cueFor(go('single'))).toBe('vorIntro')
    go('camera')
    go({ type: 'tracking', status: 'live' })
    const lesson = go('watch', 200)
    expect(lesson).toMatchObject({ phase: 'example', tracking: 'off', camera: false, lesson: 'watchTurn' })
    expect(isRunning(lesson)).toBe(false)
    expect(go({ type: 'tracking', status: 'live' }, 450)).toBe(lesson)
    expect(go('start', 500)).toBe(lesson)
    expect(go('clear', 550)).toBe(lesson)
    expect(go('coachBack', 700)).toMatchObject({ phase: 'welcome', camera: false })
  })

  it('returns to the original entry point on Back, with no answer or camera retained', () => {
    for (const direct of [false, true]) {
      const go = practice()
      go('practice')
      go('single')
      if (!direct) go('supported')
      for (const e of ['watch', 'taught', 'clear', 'vertical', 'camera'] as const) go(e)
      expect(go('coachBack')).toMatchObject({ phase: 'target', clearRounds: 0, camera: false })
      expect(go('coachBack')).toMatchObject({ phase: 'example', lesson: 'watchEnd' })
      expect(go('coachBack').phase).toBe(direct ? 'welcome' : 'pattern')
    }
  })

  it('never counts the initial check, a movement, a timer or an unanswered round as clear', () => {
    const go = start(true)
    const reading = go({ type: 'movement', cycles: 7, moving: false }, 5_000)
    expect(reading).toMatchObject({ cycles: 7, clearRounds: 0 })
    expect(go('clear', 10_000)).toBe(reading)
    const gate = go('tick', 200_000)
    expect(gate).toMatchObject({ phase: 'clarity', elapsedMs: BLOCK_MS, clearRounds: 0 })
    expect(go('tick', 250_000)).toBe(gate)
    expect(go('clear', 300_000).clearRounds).toBe(1)
    expect(go('clear', 300_100).clearRounds).toBe(1)
    go({ type: 'tracking', status: 'live' }, 300_200)
    go('tick', 300_200 + BLOCK_MS)
    const end = go('restNow', 400_000)
    expect(end).toMatchObject({ phase: 'done', clearRounds: 1, elapsedMs: 2 * BLOCK_MS })
    expect(end.last).not.toHaveProperty('clearRounds')
    expect(go('home', 500_000).clearRounds).toBe(0)
  })

  for (const camera of [true, false]) {
    it('ends on blur with camera ' + (camera ? 'on' : 'off') + ' even if a cue was just due', () => {
      const go = start(camera)
      const end = go('blur', 10_025)
      expect(end).toMatchObject({ phase: 'done', clearRounds: 0, camera: false, tracking: 'off', elapsedMs: 10_025 })
      expect(end.last).toMatchObject({ outcome: 'stopped', activeSeconds: 10.025, trackedSeconds: camera ? 10.025 : 0 })
      expect(cueFor(end)).toBe('vorStop')
      expect(isRunning(end)).toBe(false)
      expect(go('tick', 300_000)).toBe(end)
      expect(go('clear', 300_100)).toBe(end)
      expect(go({ type: 'tracking', status: 'live' }, 300_200)).toBe(end)
      expect(go('unwell', 300_300).phase).toBe('unwell')
    })
    it('counts each explicit clear report including the last without storing symptom data, camera ' + camera, () => {
      const go = start(camera)
      for (let n = 1; n <= PRACTICE_MS / BLOCK_MS; n++) {
        const stop = BLOCK_MS * n
        expect(go('tick', stop - BLOCK_MS + FOCUS_MS).phase).toBe('rest')
        const check = go('tick', stop)
        expect(check).toMatchObject({ phase: 'clarity', clearRounds: n - 1 })
        expect(cueFor(check)).toBe(camera && stop < PRACTICE_MS ? 'vorCheck' : 'clarity')
        const next = go('clear', stop)
        expect(next.clearRounds).toBe(n)
        if (stop < PRACTICE_MS) {
          expect(next.phase).toBe(camera ? 'cameraConnect' : 'focus')
          if (camera) expect(go({ type: 'tracking', status: 'live' }, stop).phase).toBe('focus')
        } else {
          expect(next).toMatchObject({ phase: 'done', camera: false, elapsedMs: PRACTICE_MS })
          expect(next.last?.outcome).toBe('completed')
          expect(next.last).not.toHaveProperty('clearRounds')
        }
      }
    })
  }
  it('a spoken check-in can continue without reopening capture', () => {
    const go = start(true)
    go('tick', BLOCK_MS)
    expect(go({ type: 'clear', timerOnly: true }, 32_000)).toMatchObject({
      phase: 'focus', camera: false, tracking: 'timed', clearRounds: 1, previewSlot: false,
    })
  })
  it('ignores blur during the watch-only example and the synthetic demo', () => {
    const go = practice()
    for (const step of ['practice', 'single', 'watch', 'demo'] as const) {
      const before = go(step)
      expect(go('blur')).toBe(before)
    }
  })
  it('allows a spoken negative answer before practice without opening the journal', () => {
    for (const setup of [false, true]) {
      const go = practice()
      for (const step of ['practice', 'single', 'watch', 'taught'] as const) go(step)
      if (setup) {
        go('clear')
        go('camera')
      }
      const rest = go('blur', 600)
      expect(rest).toMatchObject({phase: 'planFirst', camera: false, clearRounds: 0})
      expect(rest.last).toBeUndefined()
    }
  })
  it.each(['pause', 'rest', 'clarity'] as const)('accepts a delayed blur report during %s', phase => {
    const go = start(true)
    const time = phase === 'pause' ? 500 : phase === 'rest' ? FOCUS_MS : BLOCK_MS
    go(phase === 'pause' ? 'pause' : 'tick', time)
    const end = go('blur', time + 200)
    expect(end).toMatchObject({ phase: 'done', camera: false, clearRounds: 0 })
    expect(end.last?.outcome).toBe('stopped')
  })
})

it('explains why standing has two check-ins before asking the purpose', () => {
  const go = practice()
  expect(cueFor(go('standing'))).toBe('standPurpose')
  expect(cueFor(go('walk'))).toBe('seated')
  expect(go('steady').phase).toBe('seated')
})
