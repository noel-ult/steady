import { expect, it } from 'vitest'
import { canStartCue, cueFor } from '../src/accessibility/useGuidance'
import { BLOCK_MS, FOCUS_MS, PRACTICE_MS } from '../src/session/clock'
import { initialSession, reduceSession, type Intent } from '../src/session/machine'

function model() {
  let session = initialSession()
  return (action: Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage'> | Intent, now = 0) => {
    const event = typeof action === 'string' ? { type: action } : action
    session = reduceSession(session, { ...event, now })
    return session
  }
}

function practice(camera = false) {
  const go = model()
  go('practice')
  go('twoTargets')
  expect(cueFor(go('taught'))).toBe('shiftCheck')
  expect(cueFor(go('clear'))).toBe('shiftGuide')
  if (camera) {
    go('camera')
    go({ type: 'tracking', status: 'live' })
  }
  return go
}

it('allows selection only at welcome and uses observation narration throughout the example', () => {
  const go = model()
  expect(cueFor(go('twoTargets'))).toBe('home')
  expect(cueFor(go('practice'))).toBe('vorIntro')
  expect(cueFor(go('twoTargets'))).toBe('shiftIntro')
  expect(cueFor(go('oneTarget'))).toBe('vorIntro')
  go('twoTargets')
  const example = go('watch')
  expect(cueFor(example)).toBe('shiftExample')
  expect(canStartCue(example, 'sunEyes', 0)).toBe(false)
  for (const command of ['oneTarget', 'clear', 'start', 'horizontal'] as const) expect(go(command)).toBe(example)
  const paused = go('pause', 5000)
  expect(canStartCue(paused, cueFor(paused), 5000)).toBe(false)
  expect(cueFor(go('resume', 6000))).toBe('shiftExample')
  expect(cueFor(go('nextExample', 18000))).toBe('watchEnd')
  expect(cueFor(go('start', 19000))).toBe('watchEnd')
  expect(cueFor(go('rewatch', 20000))).toBe('shiftExample')
  expect(cueFor(go('finishLesson', 20500))).toBe('planFirst')
})

it('does not give conflicting voice prompts when a camera is still starting', () => {
  const go = practice(true)
  expect(cueFor(go('start'))).toBe('sunEyes')
  const lost = go({ type: 'tracking', status: 'lost' }, 800)
  expect(cueFor(lost)).toBe('sunEyes')
  expect(canStartCue(lost, 'sunEyes', 800)).toBe(false)
  go({ type: 'tracking', status: 'live' }, 1300)
  expect(cueFor(go('tick', 4100))).toBe('sunEyes')
  expect(cueFor(go('tick', 6000))).toBe('restHead')
})

it('gives one instruction per step, including the last head turn and one continuous rest', () => {
  const go = practice()
  const origin = 30_000
  go('start', origin)
  for (const [offset, cue] of [[0, 'sunEyes'], [4000, 'sunHead'], [9000, 'leafEyes'], [13000, 'leafHead']] as const) {
    const now = origin + offset
    const s = go('tick', now)
    expect(cueFor(s)).toBe(cue)
    expect(canStartCue(s, cue, now + 550)).toBe(true)
    expect(canStartCue(s, cue, now + 551)).toBe(false)
    expect(canStartCue(s, cue === 'sunEyes' ? 'sunHead' : 'sunEyes', now)).toBe(false)
  }
  for (const offset of [18000, FOCUS_MS, BLOCK_MS - 1]) expect(cueFor(go('tick', origin + offset))).toBe('restHead')
  expect(cueFor(go('tick', origin + BLOCK_MS))).toBe('shiftReview')
  const next = go('clear', origin + 42000)
  expect(cueFor(next)).toBe('sunEyes')
  expect(canStartCue(next, 'sunEyes', origin + 42001)).toBe(true)
})

it('keeps a stable cue as the head turns, without replaying a prompt after the response', () => {
  const go = practice(true)
  go('start')
  go({ type: 'shiftStage', cue: 'sunEyes', stage: 'ready' }, 800)
  const head = go('tick', 4000)
  expect(cueFor(head)).toBe('sunHead')
  expect(canStartCue(head, 'sunHead', 4020)).toBe(true)
  for (const stage of ['moving', 'seen'] as const) {
    const s = go({ type: 'shiftStage', cue: 'sunHead', stage }, 4400)
    expect(cueFor(s)).toBe('sunHead')
    expect(canStartCue(s, 'sunHead', 4450)).toBe(false)
  }
  const lost = go({ type: 'tracking', status: 'lost' }, 4500)
  expect(cueFor(lost)).toBe('restHead')
  expect(canStartCue(lost, 'sunHead', 4500)).toBe(false)
  expect(cueFor(go({ type: 'tracking', status: 'live' }, 4700))).toBe('restHead')
  expect(cueFor(go('blur', 5000))).toBe('shiftStop')
})

it('prioritizes caution, pause and help over every two-picture movement prompt', () => {
  const go = practice(true)
  go('coaching')
  go('start')
  const caution = go('slower', 200)
  expect(cueFor(caution)).toBe('slower')
  expect(canStartCue(caution, 'sunEyes', 210)).toBe(false)
  expect(cueFor(go('tick', 3500))).toBe('restHead')
  const paused = go('pause', 3600)
  expect(canStartCue(paused, 'restHead', 3600)).toBe(false)
  expect(cueFor(go('resume', 5000))).toBe('restHead')
  expect(cueFor(go('unwell', 5100))).toBe('unwell')
})

it('only mentions continuing the camera while another camera round is available', () => {
  const go = practice(true)
  go('start')
  for (let end = BLOCK_MS; end <= PRACTICE_MS; end += BLOCK_MS) {
    const review = go('tick', end)
    expect(cueFor(review)).toBe(end < PRACTICE_MS ? 'shiftCameraReview' : 'shiftReview')
    expect(cueFor(go('clear', end))).toBe(end < PRACTICE_MS ? 'sunEyes' : 'complete')
  }
})
