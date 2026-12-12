import { expect, it } from 'vitest'
import { canStartCue, cueFor, voiceAction } from '../src/accessibility/useGuidance'
import { BLOCK_MS, FOCUS_MS, PRACTICE_MS } from '../src/session/clock'
import { initialSession, reduceSession, type Intent, type Session } from '../src/session/machine'

function model() {
  let session = initialSession()
  return (action: Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent, now = 0) => {
    const event = typeof action === 'string' ? { type: action } : action
    session = reduceSession(session, { ...event, now })
    return session
  }
}

function practice(camera = false) {
  const go = model()
  go('practice')
  go('single')
  go('twoTargets')
  expect(cueFor(go('taught'))).toBe('shiftCheck')
  expect(cueFor(go('clear'))).toBe('shiftGuide')
  if (camera) {
    go('camera')
    go({ type: 'tracking', status: 'live' })
  }
  return go
}

it('narrates the single exercise choice at welcome and uses observation narration throughout the example', () => {
  const go = model()
  expect(cueFor(go('twoTargets'))).toBe('home')
  expect(cueFor(go('practice'))).toBe('activitiesIntro')
  expect(cueFor(go('single'))).toBe('vorIntro')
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
    expect(cueFor(go('clear', end))).toBe(end < PRACTICE_MS ? 'restHead' : 'complete')
    if (end < PRACTICE_MS) expect(cueFor(go({ type: 'tracking', status: 'live' }, end))).toBe('sunEyes')
  }
})

it('uses the stop warning for the target on screen even between exercises', () => {
  const go = model()
  go('practice')
  expect(cueFor(go('selectRoutine'))).toBe('pickSkills')
  for (const skill of ['nod', 'verticalShift'] as const) go({ type: 'selectSkill', skill })
  expect(cueFor(go('taught'))).toBe('targetCheck')
  expect(cueFor(go('clear'))).toBe('setReady')
  const nod = go('start')
  expect(cueFor(nod)).toBe('coachNod')
  expect(cueFor(reduceSession(nod, { type: 'blur', now: 1500 }))).toBe('vorStop')
  const review = go('tick', BLOCK_MS)
  expect(cueFor(review)).toBe('clarity')
  expect(cueFor(reduceSession(review, { type: 'restNow', now: BLOCK_MS }))).toBe('vorStop')
  const next = go('clear', BLOCK_MS)
  expect(cueFor(next)).toBe('newPictures')
  expect(cueFor(reduceSession(next, { type: 'restNow', now: BLOCK_MS }))).toBe('shiftStop')
  const highLow = go('startSkill', BLOCK_MS)
  expect(cueFor(highLow)).toBe('sunEyes')
  expect(cueFor(reduceSession(highLow, { type: 'blur', now: BLOCK_MS + 1000 }))).toBe('shiftStop')
  for (const [offset, cue, stale] of [[4000, 'sunHigh', 'sunHead'], [13000, 'leafLow', 'leafHead']] as const) {
    if (offset === 13000) go('tick', BLOCK_MS + 9000)
    const current = go('tick', BLOCK_MS + offset)
    expect(cueFor(current)).toBe(cue)
    expect(canStartCue(current, stale, BLOCK_MS + offset)).toBe(false)
    expect(canStartCue(current, cue, BLOCK_MS + offset + 550)).toBe(true)
    expect(canStartCue(current, cue, BLOCK_MS + offset + 551)).toBe(false)
  }
  expect(cueFor(go('tick', 2 * BLOCK_MS))).toBe('shiftReview')
  expect(cueFor(go('clear', 2 * BLOCK_MS))).toBe('complete')
})

for (const [skill, first, other, tracked] of [
  ['turn', 'coachTurn', 'otherTurn', 'smallTurn'],
  ['nod', 'coachNod', 'otherNod', 'smallNod'],
] as const) {
  function setup() {
    const go = model()
    go('practice')
    go('selectRoutine')
    go({ type: 'selectSkill', skill })
    go('taught')
    go('clear')
    return go
  }

  it('expires timed ' + skill + ' prompts even when the clock tick or download arrives late', () => {
    const go = setup()
    const start = go('start', 1000)
    expect(cueFor(start)).toBe(first)
    expect(canStartCue(start, first, 3500)).toBe(true)
    expect(canStartCue(start, first, 3501)).toBe(false)
    expect(canStartCue(start, other, 1100)).toBe(false)
    const second = go('tick', 11000)
    expect(cueFor(second)).toBe(other)
    expect(canStartCue(second, other, 13500)).toBe(true)
    expect(canStartCue(second, other, 13501)).toBe(false)
    expect(canStartCue(go('tick', 21000), other, 21001)).toBe(false)
  })

  it('suppresses the camera ' + skill + ' prompt after a response, interruption or delay', () => {
    const go = setup()
    go('camera')
    go({ type: 'tracking', status: 'live' })
    const start = go('start', 1000)
    expect(canStartCue(start, 'findCentre', 2500)).toBe(true)
    expect(canStartCue(start, 'findCentre', 2501)).toBe(false)
    expect(canStartCue(start, first, 1100)).toBe(false)
    go({ type: 'movement', stage: 'ready', moving: false, cycles: 0 }, 1800)
    const instruction = go('tick', 4000)
    expect(cueFor(instruction)).toBe(tracked)
    expect(canStartCue(instruction, tracked, 5500)).toBe(true)
    expect(canStartCue(instruction, tracked, 5501)).toBe(false)
    const moved = go({ type: 'movement', stage: 'away', moving: true, cycles: 0 }, 4400)
    expect(canStartCue(moved, tracked, 4401)).toBe(false)
    const lost = go({ type: 'tracking', status: 'lost' }, 4600)
    expect(cueFor(lost)).toBe('restHead')
    expect(canStartCue(lost, tracked, 4601)).toBe(false)
    expect(canStartCue(lost, 'restHead', 4601)).toBe(true)
  })
}

it('keeps the seated narration within the same movement across pause and resume', () => {
  const go = model()
  go('practice')
  expect(cueFor(go('seatedIntro'))).toBe('seatedIntro')
  const toes = go('startSeated', 100)
  expect(canStartCue(toes, 'toesCue', 2599)).toBe(true)
  expect(canStartCue(toes, 'toesCue', 2600)).toBe(false)
  expect(canStartCue(go('pause', 2100), 'toesCue', 2110)).toBe(false)
  const resumed = go('resume', 8000)
  expect(canStartCue(resumed, 'toesCue', 8499)).toBe(true)
  expect(canStartCue(resumed, 'toesCue', 8500)).toBe(false)
  const check = go('tick', 16000)
  expect(cueFor(check)).toBe('seatedReview')
  expect(canStartCue(check, 'toesCue', 16000)).toBe(false)
  const heels = go('seatedOkay', 20000)
  expect(canStartCue(heels, 'toesCue', 20001)).toBe(false)
  expect(canStartCue(heels, 'heelsCue', 20001)).toBe(true)
  expect(cueFor(go('restNow', 21000))).toBe('seatedEnd')
})

it('keeps the four demonstration clips within their own illustrated step even on replay', () => {
  const go = model()
  go('practice')
  let step = go('tour', 100)
  for (const cue of ['watchTurn', 'watchNod', 'shiftExample', 'highLowExample'] as const) {
    const start = step.lessonStart!
    expect(cueFor(step)).toBe(cue)
    expect(canStartCue(step, cue, start)).toBe(true)
    expect(canStartCue(step, cue, start + 2500)).toBe(false)
    const replay = go('repeatStep', start + 5000)
    expect(canStartCue(replay, cue, start + 5010)).toBe(true)
    step = go('nextExample', start + 17000)
    expect(canStartCue(step, cue, start + 17000)).toBe(false)
  }
  expect(cueFor(step)).toBe('watchEnd')
  expect(canStartCue(step, 'watchEnd', 200000)).toBe(true)
})

it('lets Done leave the seated ending without confirming or starting any new exercise', () => {
  const go = model()
  function noVoiceConfirmation(session: Session) {
    for (const command of ['reportedOkay', 'start', 'resume', 'clear'] as const) {
      const type = voiceAction(session.phase, command)
      expect(reduceSession(session, { type, now: 2 * BLOCK_MS })).toBe(session)
    }
  }
  go('practice')
  noVoiceConfirmation(go('seatedIntro'))
  go('startSeated')
  noVoiceConfirmation(go('tick', 10000))
  const end = go('restNow')
  expect(end.phase).toBe('seatedDone')
  const done = voiceAction(end.phase, 'reportedOkay')
  expect(go(done).phase).toBe('home')
  expect(voiceAction('afterRise', 'reportedOkay')).toBe('reportedOkay')

  go('practice')
  go('selectRoutine')
  go({ type: 'selectSkill', skill: 'turn' })
  noVoiceConfirmation(go({ type: 'selectSkill', skill: 'sideShift' }))
  go('taught')
  const setup = go('clear')
  expect(go(voiceAction(setup.phase, 'start')).phase).toBe('focus')
  go('tick', BLOCK_MS)
  noVoiceConfirmation(go('clear', BLOCK_MS))
})
