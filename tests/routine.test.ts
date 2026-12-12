import { describe, expect, it } from 'vitest'
import { canStartCue, cueFor } from '../src/accessibility/useGuidance'
import { BLOCK_MS, FOCUS_MS, PRACTICE_MS } from '../src/session/clock'
import { cameraStandby, initialSession, isRunning, reduceSession, type Intent, type Session } from '../src/session/machine'
import { practiceDuration, skillInfo, skills, type Skill } from '../src/session/routine'
import { SEATED_STEP_MS, seatedMoves } from '../src/session/seated'

type Action = Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent
const earlier = { mode: 'standing', activeSeconds: 30, trackedSeconds: 0, slowerCueCount: 0, outcome: 'completed' } as const

function menu() {
  let s: Session = { ...initialSession(), last: earlier }
  const go = (input: Action, now = 0) => {
    const action = typeof input === 'string' ? { type: input } : input
    return s = reduceSession(s, { ...action, now })
  }
  go('practice')
  return go
}

function picked(...items: Skill[]) {
  const go = menu()
  go('selectRoutine')
  for (const skill of items) go({ type: 'selectSkill', skill })
  return go
}

function cameraSetup(...items: Skill[]) {
  const go = picked(...items)
  go('taught')
  go('clear')
  go('camera')
  go({ type: 'tracking', status: 'live' })
  go('start')
  return go
}

describe('four-part watch-only example', () => {
  it('shows both axes and both tasks, cannot begin movement, and never records a session', () => {
    const go = menu()
    let s = go('tour')
    for (const [i, cue] of ['watchTurn', 'watchNod', 'shiftExample', 'highLowExample'].entries()) {
      expect(s).toMatchObject({ phase: 'example', camera: false, tourIndex: i, ...settings(skills[i]) })
      expect(cueFor(s)).toBe(cue)
      for (const event of ['camera', 'taught', 'start', 'startSkill', 'clear', 'well', 'tick'] as const)
        expect(go(event, 300_000)).toBe(s)
      s = go('nextExample', (i + 1) * 12_000)
    }
    expect(cueFor(s)).toBe('watchEnd')
    expect(go('nextExample')).toBe(s)
    expect(go('rewatch')).toMatchObject({ tourIndex: 0, twoTargets: false, axis: 'horizontal' })
    expect(go('finishLesson')).toMatchObject({ phase: 'activities', last: earlier, camera: false })
  })

  it('keeps a paused preview still regardless of a late timer or another direction button', () => {
    const go = picked('verticalShift', 'turn')
    go('tour')
    go('nextExample', 500)
    const s = go('hidden', 650)
    expect(s.paused).toBe(true)
    for (const event of ['previousExample', 'nextExample', 'repeatStep', 'rewatch'] as const)
      expect(go(event, 100_000)).toBe(s)
    expect(go('resume', 104_000)).toMatchObject({ paused: false, tourIndex: 1, lessonStart: 104_000 })
    expect(go('previousExample', 105_000)).toMatchObject({ tourIndex: 0, lessonStart: 105_000 })
    expect(go('coachBack')).toMatchObject({ phase: 'selectRoutine', routine: ['turn', 'verticalShift'] })
  })
})

function settings(skill: Skill) {
  const { axis, twoTargets } = skillInfo[skill]
  return { axis, twoTargets }
}

describe('selected exercises and check-ins', () => {
  it('starts empty and requires a selection, manual confirmation, clear target and Start', () => {
    const go = picked()
    for (const event of ['clear', 'taught', 'start', 'startSkill', 'camera'] as const)
      expect(go(event)).toMatchObject({ phase: 'selectRoutine', routine: [], camera: false })
    go({ type: 'selectSkill', skill: 'turn' })
    expect(go({ type: 'selectSkill', skill: 'turn' }).routine).toEqual([])
    go({ type: 'selectSkill', skill: 'nod' })
    expect(go('start').phase).toBe('selectRoutine')
    expect(go('taught').phase).toBe('target')
    expect(go('start').phase).toBe('target')
    expect(go('clear').phase).toBe('prepare')
    expect(go('horizontal').axis).toBe('vertical')
    expect(go('camera').camera).toBe(true)
    expect(go('coachBack')).toMatchObject({ phase: 'target', camera: false, axis: 'vertical' })
    expect(go('coachBack')).toMatchObject({ phase: 'selectRoutine', routine: ['nod'] })
    expect(go('coachBack').phase).toBe('activities')
    expect(go('selectRoutine').routine).toEqual([])
    expect(practiceDuration()).toBe(PRACTICE_MS)
  })

  // All 15 nonempty subsets, including ones beginning and ending on a
  // picture exercise. A change of exercise is never inferred from time.
  for (let mask = 1; mask < 2 ** skills.length; mask++) {
    const selected = skills.filter((_, i) => mask & (1 << i))
    it('requires each clear-and-comfortable check for ' + selected.join(', '), () => {
      const go = picked(...selected.slice().reverse())
      const check = go('taught')
      expect(check).toMatchObject({ phase: 'target', routine: selected, ...settings(selected[0]) })
      expect(practiceDuration(check.routine)).toBe(selected.length * BLOCK_MS)
      expect(go('clear').phase).toBe('prepare')
      let now = 500
      for (const [i, skill] of selected.entries()) {
        const start = go(i ? 'startSkill' : 'start', now)
        expect(start).toMatchObject({ phase: 'focus', elapsedMs: i * BLOCK_MS, clearRounds: i,
          tracking: 'timed', ...settings(skill) })
        expect(isRunning(start)).toBe(true)
        expect(cueFor(start)).toBe(skill === 'turn' ? 'coachTurn' : skill === 'nod' ? 'coachNod' : 'sunEyes')
        if (start.twoTargets) {
          const high = skill === 'verticalShift'
          const head = go('tick', now + 4_000)
          expect(cueFor(head)).toBe(high ? 'sunHigh' : 'sunHead')
          expect(canStartCue(head, cueFor(head), now + 4_100)).toBe(true)
          expect(canStartCue(head, cueFor(head), now + 4_600)).toBe(false)
          expect(cueFor(go('tick', now + 9_000))).toBe('leafEyes')
          expect(cueFor(go('tick', now + 13_000))).toBe(high ? 'leafLow' : 'leafHead')
        }
        expect(go('tick', now + FOCUS_MS).phase).toBe('rest')
        now += 300_000
        const review = go('tick', now)
        expect(review).toMatchObject({ phase: 'clarity', elapsedMs: (i + 1) * BLOCK_MS,
          clearRounds: i, tracking: 'off' })
        expect(go('startSkill', now)).toBe(review)
        expect(go('tick', now + 5000)).toBe(review)
        now += 20_000
        const next = go('clear', now)
        if (i + 1 === selected.length) {
          expect(next).toMatchObject({ phase: 'done', clearRounds: selected.length,
            last: { mode: 'practice', outcome: 'completed', activeSeconds: selected.length * 30, trackedSeconds: 0 } })
          expect(next.last).not.toHaveProperty('cycles')
        } else {
          expect(next).toMatchObject({ phase: 'nextSkill', clearRounds: i + 1, ...settings(selected[i + 1]) })
          expect(cueFor(next)).toBe(next.twoTargets ? 'newPictures' : 'newLetter')
          for (const event of ['clear', 'tick', 'start', 'well', 'camera', 'seatedOkay', 'resume'] as const)
            expect(go(event, now)).toBe(next)
        }
      }
    })
  }

  it('suspends measurement between tasks and begins each clock on a fresh camera reading', () => {
    const go = cameraSetup('nod', 'sideShift', 'verticalShift')
    go({ type: 'movement', cycles: 3, pairs: 1, moving: false }, 4000)
    expect(cameraStandby(go('tick', 20_000))).toBe(true)
    expect(go('tick', 30_000)).toMatchObject({ phase: 'clarity', trackedMs: 20_000, liveSinceMs: null })
    const next = go('clear', 72_000)
    expect(next).toMatchObject({ phase: 'nextSkill', camera: true, tracking: 'off', turn: undefined, shift: undefined })
    expect(go({ type: 'tracking', status: 'live' }, 73_000)).toBe(next)
    expect(cameraStandby(next)).toBe(true)
    const wake = go('startSkill', 80_000)
    expect(wake).toMatchObject({ phase: 'cameraConnect', tracking: 'loading', originMs: null, shift: undefined })
    expect(cameraStandby(wake)).toBe(false)
    expect(go('tick', 80_200)).toBe(wake)
    expect(go({ type: 'tracking', status: 'live' }, 80_250)).toMatchObject({ phase: 'focus', tracking: 'live', previewSlot: true,
      roundStart: { cycles: 3, pairs: 1 }, turn: undefined, shift: { cue: 'sunEyes' } })
    expect(go('tick', 110_000).phase).toBe('rest')
    expect(go('tick', 110_250).phase).toBe('clarity')
    go('clear', 112_000)
    expect(go('hidden', 113_000)).toMatchObject({ camera: false, tracking: 'off', phase: 'nextSkill' })
    expect(go('startSkill', 120_000)).toMatchObject({ tracking: 'timed', previewSlot: false, axis: 'vertical' })
    go('tick', 150_000)
    expect(go('clear', 156_000).last).toEqual({ mode: 'practice', outcome: 'completed',
      trackedSeconds: 40, activeSeconds: 90, slowerCueCount: 0 })
  })

  it('stays on the selected exercise through a failed wake, retry and fresh preview', () => {
    const go = cameraSetup('turn', 'verticalShift')
    go('tick', BLOCK_MS)
    const check = go({ type: 'clear', timerOnly: true }, 36_000)
    expect(check).toMatchObject({ phase: 'nextSkill', camera: true, clearRounds: 1, axis: 'vertical', twoTargets: true })
    expect(cameraStandby(check)).toBe(true)
    go('startSkill', 45_000)
    const failed = go({ type: 'tracking', status: 'timed', issue: 'tracking' }, 57_000)
    expect(failed).toMatchObject({ phase: 'nextSkill', camera: false, issue: 'tracking', elapsedMs: BLOCK_MS })
    expect(go({ type: 'tracking', status: 'live' }, 57_010)).toBe(failed)
    const loading = go('retryCamera', 58_000)
    expect(cameraStandby(loading)).toBe(false)
    expect(go('startSkill', 58_500)).toBe(loading)
    const ready = go({ type: 'tracking', status: 'live' }, 59_000)
    expect(ready).toMatchObject({ phase: 'nextSkill', elapsedMs: BLOCK_MS, trackedMs: FOCUS_MS, liveSinceMs: null })
    expect(go('tick', 70_000)).toBe(ready)
    expect(go('startSkill', 75_000)).toMatchObject({ phase: 'focus', originMs: 45_000, liveSinceMs: 75_000,
      shift: { cue: 'sunEyes' }, clearRounds: 1, trackedMs: FOCUS_MS })
    expect(go('tick', 105_000)).toMatchObject({ phase: 'clarity', camera: false, trackedMs: 2 * FOCUS_MS })
  })

  for (const action of ['hidden', 'pause'] as const) {
    it(action + ' releases capture even when it beats a delayed check-in timer', () => {
      const go = cameraSetup('turn', 'nod')
      const stopped = go(action, 35_000)
      expect(cameraStandby(stopped)).toBe(false)
      expect(stopped).toMatchObject({ phase: 'clarity', camera: false, elapsedMs: BLOCK_MS, trackedMs: FOCUS_MS })
      expect(go({ type: 'tracking', status: 'live' }, 36_000)).toBe(stopped)
    })
  }

  for (const exit of ['restNow', 'blur', 'unwell', 'home'] as const) {
    it(exit + ' at the next target never credits a second exercise', () => {
      const go = cameraSetup('turn', 'verticalShift')
      go('tick', BLOCK_MS)
      go('clear', BLOCK_MS + 1)
      const stopped = go(exit, BLOCK_MS + 5_000)
      expect(stopped).toMatchObject({ camera: false, originMs: null, tracking: 'off',
        last: { activeSeconds: 30, trackedSeconds: 20, outcome: exit === 'unwell' ? 'unwell' : 'stopped' } })
      expect(go('startSkill', BLOCK_MS + 6_000)).toBe(stopped)
      if (exit === 'unwell') expect(stopped.phase).toBe('unwell')
    })
  }
})

describe('independent seated feet and hands activity', () => {
  it('returns to the same advice on Back, and forgets the symptom on Start', () => {
    const go = menu()
    go('supported')
    go('gettingUp')
    go('seatedIntro')
    expect(go('coachBack')).toMatchObject({ phase: 'advice', pattern: 'gettingUp' })
    expect(go('coachBack').phase).toBe('pattern')
    expect(go('coachBack').phase).toBe('activities')
    go('supported')
    go('gettingUp')
    go('seatedIntro')
    expect(go('startSeated').pattern).toBeUndefined()
  })

  it('never prompts standing, turns on a camera, or writes to practice results', () => {
    const go = menu()
    const intro = go('seatedIntro')
    for (const action of ['well', 'start', 'camera', 'seatedOkay', 'tick'] as const) expect(go(action)).toBe(intro)
    let now = 100
    let s = go('startSeated', now)
    for (const movement of seatedMoves) {
      expect(s).toMatchObject({ phase: 'seatedMove', camera: false, seatedStep: { movement, elapsed: 0 } })
      expect(cueFor(s)).toBe(movement + 'Cue')
      expect(go('seatedOkay', now)).toBe(s)
      expect(go('tick', now + SEATED_STEP_MS - 1).phase).toBe('seatedMove')
      const rest = go('tick', now + 180_000)
      expect(rest).toMatchObject({ phase: 'seatedCheck', seatedStep: { movement, elapsed: SEATED_STEP_MS, since: null } })
      for (const event of ['tick', 'startSeated', 'camera', 'start', 'reportedOkay', 'clear', 'steady', 'well'] as const)
        expect(go(event, now + 240_000)).toBe(rest)
      now += 250_000
      s = go('seatedOkay', now)
    }
    expect(s).toMatchObject({ phase: 'seatedDone', camera: false, last: earlier })
    expect(go('home').last).toBe(earlier)
  })

  for (const action of ['hidden', 'pause'] as const) {
    it(action + ' stops the timer until deliberate resume', () => {
      const go = menu()
      go('seatedIntro')
      go('startSeated', 100)
      const pause = go(action, 3_100)
      expect(pause).toMatchObject({ paused: true, seatedStep: { elapsed: 3_000, since: null } })
      expect(go('tick', 200_000)).toBe(pause)
      go('resume', 220_000)
      expect(go('tick', 226_999).phase).toBe('seatedMove')
      expect(go('tick', 227_000).phase).toBe('seatedCheck')
    })
  }
  for (const exit of ['unwell', 'restNow', 'blur', 'home'] as const) {
    it(exit + ' immediately stops the illustrated step without changing practice history', () => {
      const go = menu()
      go('seatedIntro')
      go('startSeated')
      const s = go(exit, 4500)
      expect(s).toMatchObject({ phase: exit === 'unwell' || exit === 'home' ? exit : 'seatedDone',
        camera: false, last: earlier })
      expect(s.seatedStep).toBeUndefined()
      expect(go('seatedOkay', 11_000)).toBe(s)
    })
  }
})
