import { describe, expect, it } from 'vitest'
import { cueFor } from '../src/accessibility/useGuidance'
import { beginGuide, GUIDE_ROUNDS, question } from '../src/session/guide'
import { initialSession, isRunning, reduceSession, type Intent } from '../src/session/machine'
import type { LiveReading } from '../src/vision/liveMotion'
import { MotionHistory } from '../src/family/summary'

const returned: LiveReading = { state: 'returned', trackedMs: 1600, returns: 1, samples: 17 }
const waiting: LiveReading = { ...returned, state: 'waiting' }

function session(camera = false) {
  let state = initialSession()
  let clock = 0
  const go = (action: Intent | Exclude<Intent['type'], 'movement' | 'tracking'>, seen?: LiveReading) => {
    state = reduceSession(state, { ...(typeof action === 'string' ? { type: action } : action), now: clock += 100, seen })
    return state
  }
  go('practice')
  if (camera) { go('camera'); go({ type: 'tracking', status: 'live' }) }
  go('beginGuide')
  return go
}

describe('the seated picture guide', () => {
  it('always offers the picture exactly once, independent of position and round', () => {
    const pictures = new Set<string>()
    const indices = new Set<number>()
    for (let seed = 0; seed < 192; seed++) {
      const used = new Set<string>()
      for (let round = 0; round < GUIDE_ROUNDS; round++) {
        const q = question({ ...beginGuide(seed), round })
        expect(q.choices.filter(p => p === q.target)).toHaveLength(1)
        indices.add(q.choices.indexOf(q.target))
        pictures.add(q.target)
        for (const p of q.choices) used.add(p)
      }
      expect(used.size).toBe(6)
    }
    expect(pictures.size).toBe(6)
    expect(indices).toEqual(new Set([0, 1]))
  })

  it('counts only answers and explicit positive reports, including the final check-in', () => {
    const go = session()
    for (let i = 0; i < GUIDE_ROUNDS; i++) {
      const look = go('tick')
      expect(isRunning(look)).toBe(false)
      expect(look.phase).toBe('look')
      expect(cueFor(look)).toBe(i ? 'guideAgain' : 'guideFocus')
      const q = question(look.guide!)
      for (const action of ['firstPicture', 'comfortable', 'clear', 'taught', 'start', 'well'] as const)
        expect(go(action)).toBe(look)
      const recall = go('nextPicture')
      expect(cueFor(recall)).toBe('guideRecall')
      expect(go('nextPicture')).toBe(recall)
      expect(go('comfortable')).toBe(recall)
      const pickFirst = (q.target === q.choices[0]) === (i === 0)
      const answer = go(i === 2 ? 'skipPicture' : pickFirst ? 'firstPicture' : 'secondPicture')
      expect(answer.guide!.response).toBe(['match', 'different', 'skipped'][i])
      expect(cueFor(answer)).toBe('guideFeel')
      expect(go('secondPicture')).toBe(answer)
      expect(go('clear')).toBe(answer)
      go('comfortable')
    }
    const summary = go('tick')
    expect(cueFor(summary)).toBe('guideSummary')
    expect(summary).toMatchObject({ camera: false, phase: 'result', guide: { answered: 2, matched: 1, comfortable: 3 } })
    expect(go('comfortable')).toBe(summary)
    expect(go('home')).toEqual(initialSession())
    go('practice')
    expect(go('beginGuide').guide).toMatchObject({ answered: 0, matched: 0, comfortable: 0 })
  })

  it('acknowledges an observed return once and never credits it to a later round', () => {
    const go = session(true)
    expect(cueFor(go('guidePrompt', returned))).toBe('guideBack')
    expect(cueFor(go('guidePrompt', waiting))).toBe('guideBack')
    expect(go('nextPicture', returned)).toMatchObject({ camera: false, guide: { cameraNext: true } })
    go('skipPicture')
    expect(go('comfortable')).toMatchObject({ camera: true, tracking: 'loading', guide: { startReturns: 1 } })
    go({ type: 'tracking', status: 'live' })
    expect(cueFor(go('guidePrompt', { ...returned, state: 'visible' }))).toBe('guideRest')
  })

  it.each(['camera', 'cameraOff', 'lost', 'timed'] as const)('discards the old pose on %s, keeping the observation totals', exit => {
    const go = session(true)
    expect(go('observation', returned).guide?.motion.state).toBe('returned')
    const stopped = go(exit === 'camera' || exit === 'cameraOff' ? exit : { type: 'tracking', status: exit }, returned)
    expect(stopped.guide?.motion).toEqual(waiting)
    if (!stopped.camera) go('camera', waiting)
    const live = go({ type: 'tracking', status: 'live' })
    expect(live.guide?.motion.state).toBe('waiting')
    expect(cueFor(go('guidePrompt', { ...returned, state: 'visible' }))).toBe('guideRest')
    expect(go('finishGuide', waiting)).toMatchObject({ phase: 'result', camera: false,
      guide: { referenced: true, motion: { returns: 1, trackedMs: 1600 } } })
  })

  it('pauses without a timed transition or new camera grant', () => {
    const go = session(true)
    const look = go('tick')
    const paused = go('hidden', returned)
    expect(paused).toMatchObject({ camera: false, paused: true, originMs: null })
    for (const event of ['camera', 'guidePrompt', 'nextPicture', 'observation', 'tick'] as const)
      expect(go(event)).toBe(paused)
    const resumed = go('resume')
    expect(resumed).toMatchObject({ paused: false, camera: false, phase: 'look' })
    expect(question(resumed.guide!)).toEqual(question(look.guide!))
    expect(go('finishGuide').guide?.comfortable).toBe(0)
  })

  it.each(['recall', 'comfort'])('hiding during %s cancels camera reuse', phase => {
    const go = session(true)
    go('nextPicture')
    if (phase === 'comfort') go('firstPicture')
    expect(go('hidden').guide?.cameraNext).toBe(false)
    if (phase === 'recall') go('skipPicture')
    expect(go('comfortable').camera).toBe(false)
  })

  it.each([0, 1, 2, 3])('help clears the guide, including media, at step %i', n => {
    const go = session(true)
    go('observation', returned)
    if (n >= 1) go('nextPicture', returned)
    if (n >= 2) go('secondPicture')
    if (n >= 3) go('finishGuide', waiting)
    expect(go('unwell')).toEqual(initialSession(true))
    expect(go('comfortable').phase).toBe('unwell')
    expect(go('home')).toEqual(initialSession())
  })
})

it('sends only fresh matching mesh readings to subscribers and drops all data on release', () => {
  const history = new MotionHistory()
  const sample = { timestampMs: 0, smoothedYawDeg: -0.4, smoothedPitchDeg: 1.1, yawDeg: -0.4,
    pitchDeg: 1.1, swayDeg: 0, filteredSpeedDps: 0, yawSpeedDps: 0, totalSpeedDps: 0 }
  const updates: number[] = []
  const stop = history.subscribeMirror(() => updates.push(history.getMirror()?.sample.timestampMs ?? -1))
  history.push(sample)
  expect(history.getMirror()).toBeNull()
  expect(history.frameRate()).toBe(0)
  history.mesh = { points: new Float32Array(956), aspect: 1, lines: new Uint16Array(), outline: new Uint16Array() }
  history.push({ ...sample, timestampMs: 100 })
  expect(history.getMirror()?.sample.smoothedYawDeg).toBe(-0.4)
  expect(history.frameRate()).toBe(10)
  history.clearMirror()
  history.push({ ...sample, timestampMs: 200 })
  history.clear()
  expect(updates).toEqual([100, -1])
  expect(history.getMirror()).toBeNull()
  expect(history.latest()).toBeUndefined()
  expect(history.frameRate()).toBe(0)
  stop()
})
