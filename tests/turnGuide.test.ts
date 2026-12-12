import { expect, it } from 'vitest'
import { canStartCue, cueFor } from '../src/accessibility/useGuidance'
import { initialSession, reduceSession, type Intent } from '../src/session/machine'
import { nextSessionTick } from '../src/session/turnGuide'
import type { TurnReading } from '../src/vision/turnDetector'

function setup(camera = true) {
  let state = initialSession()
  function send(action: Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent, now = 0) {
    const event = typeof action === 'string' ? { type: action } : action
    state = reduceSession(state, { ...event, now })
    return state
  }
  function see(stage: TurnReading['stage'], now: number, cycles = 0, pairs = 0) {
    return send({ type: 'movement', stage, moving: stage === 'away', cycles, pairs }, now)
  }
  send('practice')
  send('single')
  send('taught')
  send('clear')
  send('horizontal')
  if (camera) {
    send('camera')
    send({ type: 'tracking', status: 'live' })
  }
  send('start')
  return { send, see }
}

it('requires deliberate training confirmation and a separate readiness check even with live preview', () => {
  const activities = reduceSession(initialSession(), { type: 'practice', now: 0 })
  let s = reduceSession(activities, { type: 'single', now: 0 })
  s = reduceSession(s, { type: 'camera', now: 100 })
  s = reduceSession(s, { type: 'tracking', status: 'live', now: 250 })
  for (const type of ['clear', 'start', 'horizontal', 'tick'] as const) {
    expect(reduceSession(s, { type, now: 300 })).toBe(s)
  }
  const target = reduceSession(s, { type: 'taught', now: 400 })
  expect(target).toMatchObject({ phase: 'target', camera: false, tracking: 'off', originMs: null })
  expect(reduceSession(target, { type: 'start', now: 600 })).toBe(target)
  const back = reduceSession(target, { type: 'coachBack', now: 700 })
  expect(back).toMatchObject({ phase: 'welcome', camera: false })
  expect(back.directPractice).toBeUndefined()
})

it('does not request more movement after a late alternating return, even on language or sound changes', () => {
  const { send, see } = setup()
  expect(cueFor(see('ready', 700))).toBe('findCentre')
  expect(cueFor(send('tick', 3000))).toBe('smallTurn')
  see('away', 7000)
  expect(cueFor(send('tick', 8000))).toBe('returnCentre')
  see('alternate', 9500, 1)
  expect(cueFor(send('tick', 11_000))).toBe('otherWay')
  see('away', 13_500, 1)
  const back = see('alternate', 14_600, 2, 1)
  expect(back.turn?.responded).toBe(true)
  expect(canStartCue(back, cueFor(back), 14_600)).toBe(false)
  const late = send('tick', 19_000)
  expect(late.pairs).toBe(1)
  expect(canStartCue(late, cueFor(late), 19_000)).toBe(false)
  const review = send('tick', 30_000)
  expect(review).toMatchObject({ phase:'clarity', cycles:2, pairs:1, clearRounds:0 })
  const finish = send('restNow', 40_000)
  expect(finish).toMatchObject({ phase:'done', pairs:1, clearRounds:0 })
  expect(finish.last).not.toHaveProperty('pairs')
  expect(send('home').pairs).toBe(0)
})

it('adapts the reminder only after both sides were observed, without changing the duration', () => {
  const { send, see } = setup()
  see('ready', 900)
  send('tick', 3000)
  see('away', 4200)
  expect(cueFor(see('alternate', 5500, 1))).toBe('smallTurn')
  expect(cueFor(send('tick', 7500))).toBe('otherWay')
  see('away', 9500, 1)
  see('alternate', 11_100, 2, 1)
  expect(cueFor(send('tick', 12_000))).toBe('bothWays')
  expect(send('tick', 20_000).phase).toBe('rest')
})

it('checks the end of each phrase between clock seconds so both directions can be acknowledged', () => {
  const { send, see } = setup()
  let state = see('ready', 550)
  const prompts = [cueFor(state)]
  function to(ms: number) {
    for (;;) {
      const when = nextSessionTick(state.elapsedMs, state.turn)
      expect(when).toBeGreaterThan(state.elapsedMs)
      if (when > ms) break
      // Include a little real-world timer delay on each callback.
      state = send('tick', when + 4)
      const cue = cueFor(state)
      if (cue !== prompts.at(-1)) prompts.push(cue)
    }
  }
  to(5200)
  state = see('away', 5200)
  to(6600)
  state = see('alternate', 6600, 1)
  to(9600)
  state = see('away', 9600, 1)
  to(11_100)
  state = see('alternate', 11_100, 2, 1)
  to(20_000)
  expect(prompts).toEqual(['findCentre', 'smallTurn', 'otherWay', 'bothWays', 'restHead'])
  expect(state.phase).toBe('rest')
  expect(nextSessionTick(20_004)).toBe(21_000)
})

it('never joins two partial excursions across a delayed rest callback', () => {
  const { see, send } = setup()
  see('ready', 700)
  see('away', 13_500)
  const late = see('alternate', 20_001, 1)
  expect(late).toMatchObject({ phase:'rest', cycles:0, pairs:0, tracking:'off', trackedMs:20_000 })
  expect(send({ type: 'tracking', status: 'live' }, 21_000)).toBe(late)
  expect(send('tick', 30_000).cycles).toBe(0)
  const waiting = send('clear', 35_000)
  expect(waiting).toMatchObject({ phase: 'cameraConnect', originMs: null, turn: undefined })
  expect(see('alternate', 35_200, 1)).toBe(waiting)
  expect(send({ type: 'tracking', status: 'live' }, 36_000)).toMatchObject({
    phase: 'focus', cycles: 0, pairs: 0, liveSinceMs: 36_000,
    turn: { stage: 'settling', cue: 'findCentre', since: 30_000 },
  })
})

it('gives a single rest cue across repeated dropouts even as good samples briefly return', () => {
  const { send, see } = setup()
  see('ready', 750)
  send('tick', 3000)
  const cues = new Set()
  for (let t = 3500; t < 5800; t += 350) {
    cues.add(cueFor(send({ type:'tracking', status:'lost' }, t)))
    cues.add(cueFor(send({ type:'tracking', status:'live' }, t + 170)))
    cues.add(cueFor(see('settling', t + 280)))
  }
  cues.add(cueFor(see('ready', 7200)))
  cues.add(cueFor(send('tick', 9000)))
  expect(cues).toEqual(new Set(['restHead']))
  expect(send('unwell', 9500)).toMatchObject({phase:'unwell',camera:false})
})

it('resumes after an early loss only with a fresh centre and time for the full spoken instruction', () => {
  const { send, see } = setup()
  see('ready', 600)
  send({type:'tracking',status:'lost'}, 1200)
  send({type:'tracking',status:'live'}, 3100)
  see('settling', 3250)
  expect(cueFor(send('tick', 6900))).toBe('restHead')
  expect(cueFor(see('ready', 7100))).toBe('findCentre')
  expect(cueFor(send('tick', 10_000))).toBe('findCentre')
  expect(cueFor(send('tick', 10_101))).toBe('smallTurn')
})

it('speaks no late timed direction when resuming just before rest', () => {
  const { send } = setup(false)
  send('pause', 19_000)
  const resumed = send('resume', 52_000)
  expect(canStartCue(resumed, cueFor(resumed), 52_000)).toBe(false)
  expect(cueFor(send('tick', 53_000))).toBe('restHead')
})

it('distinguishes a camera denial before Start from a camera loss during a round', () => {
  let state = initialSession()
  for (const type of ['practice', 'single', 'taught', 'clear', 'vertical', 'camera'] as const) {
    state = reduceSession(state, { type, now: 0 })
  }
  state = reduceSession(state, { type: 'tracking', status: 'timed', issue: 'denied', now: 500 })
  state = reduceSession(state, { type: 'start', now: 1500 })
  expect(cueFor(state)).toBe('coachNod')
  expect(cueFor(reduceSession(state, { type: 'tick', now: 11_500 }))).toBe('otherNod')

  const { send } = setup()
  send({ type: 'tracking', status: 'timed', issue: 'tracking' }, 5000)
  const interrupted = send('tick', 10_000)
  expect(cueFor(interrupted)).toBe('restHead')
  expect(interrupted.secondCue).toBeUndefined()
  expect(send('tick', 30_000).phase).toBe('clarity')
  const choice = send('clear', 40_000)
  expect(choice).toMatchObject({ phase: 'nextSkill', originMs: null, camera: false, issue: 'tracking' })
  expect(send('tick', 50_000)).toBe(choice)
  expect(send({ type: 'tracking', status: 'live' }, 51_000)).toBe(choice)
  const timed = send('startSkill', 52_000)
  expect(timed).toMatchObject({ phase: 'focus', tracking: 'timed', camera: false })
  expect(cueFor(timed)).toBe('coachTurn')
  expect(cueFor(send('tick', 62_000))).toBe('otherTurn')
})
