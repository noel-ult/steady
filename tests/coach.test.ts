import { describe, expect, it } from 'vitest'
import { cueFor } from '../src/accessibility/useGuidance'
import { initialSession, isRunning, modeFor, reduceSession, type Intent, type Session } from '../src/session/machine'
import { examplePose, LESSON_STEP_MS, mirrorPose } from '../src/session/lesson'
import { patterns, type SessionSummary } from '../src/types'
import type { MotionSample } from '../src/vision/angles'

const prior: SessionSummary = { mode: 'practice', activeSeconds: 30, trackedSeconds: 4, slowerCueCount: 0, outcome: 'stopped' }
type Action = Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent
function model() {
  let state: Session = { ...initialSession(), last: prior }
  return (action: Action, now = 0) => {
    const event = typeof action === 'string' ? {type: action} : action
    state = reduceSession(state, { ...event, now })
    return state
  }
}

describe('seated support with no exercise plan', () => {
  it('offers the mirror after choosing one exercise and stops it on leaving', () => {
    const go = model()
    const activities = go('practice')
    expect(activities).toMatchObject({ phase: 'activities', camera: false })
    expect(cueFor(activities)).toBe('activitiesIntro')
    expect(go('camera')).toBe(activities)
    const entry = go('single')
    expect(entry.phase).toBe('welcome')
    expect(modeFor(entry.phase)).toBe('practice')
    expect(cueFor(entry)).toBe('vorIntro')
    expect(entry.camera).toBe(false)
    expect(go('camera').camera).toBe(true)
    go({ type: 'tracking', status: 'live' })
    const seated = go('supported', 5000)
    expect(seated).toMatchObject({ phase: 'pattern', camera: false, tracking: 'off', last: prior })
    expect(go({ type: 'tracking', status: 'live' })).toBe(seated)
    expect(go('coachBack').phase).toBe('welcome')
  })

  it.each(patterns)('gives advice for %s without starting an assessment or retaining the answer', pattern => {
    const go = model()
    go('practice')
    go('single')
    go('supported')
    const response = go(pattern)
    expect(response.phase).toBe('advice')
    expect(cueFor(response)).toBe(pattern)
    expect(isRunning(response)).toBe(false)
    for (const e of ['resume','horizontal','vertical','taught','start','camera','well','steady','clear','nextExample','tick'] as const)
      expect(go(e, 500_000)).toBe(response)
    const left = go('coachBack')
    expect(left.pattern).toBeUndefined()
    expect(left.last).toBe(prior)
    go(pattern)
    const lesson = go('watch')
    expect(lesson.phase).toBe('example')
    expect(lesson.pattern).toBeUndefined()
    const end = go('finishLesson')
    expect(cueFor(end)).toBe('planFirst')
    expect(go('clear')).toBe(end)
    expect(go('home').last).toBe(prior)
  })

  it.each(['home','demo','unwell'] as const)('preserves the last real session on %s after pausing the example', action => {
    for (const pause of ['hidden', 'pause'] as const) {
      const go = model()
      go('practice')
      go('single')
      go('supported')
      go('watch', 3000)
      const held = go(pause, 6000)
      expect(held.paused).toBe(true)
      expect(go('nextExample', 16_000)).toBe(held)
      expect(go(action, 32_000).last).toBe(prior)
    }
  })

  it('only advances the illustration, never the viewer, on any number of timer events', () => {
    const go = model()
    go('practice')
    go('single')
    go('supported')
    expect(cueFor(go('watch', 5000))).toBe('watchTurn')
    go('pause', 5100)
    expect(go('resume', 51000)).toMatchObject({paused: false, lessonStart: 51000})
    expect(cueFor(go('nextExample', 63000))).toBe('watchNod')
    const end = go('nextExample', 75000)
    expect(cueFor(end)).toBe('watchEnd')
    for (const e of ['nextExample','tick','resume','clear','horizontal','start','vertical','camera'] as const) {
      expect(go(e, 90_000)).toBe(end)
    }
    expect(go('rewatch', 100_000)).toMatchObject({ phase: 'example', lesson: 'watchTurn', lessonStart: 100_000 })
    const check = go('taught')
    expect(cueFor(check)).toBe('targetCheck')
    expect(go('start')).toBe(check)
    expect(go('vertical')).toBe(check)
    const stop = go('restNow')
    expect(stop).toMatchObject({ phase: 'planFirst', last: prior, camera: false })
    expect(go('start')).toBe(stop)
  })

  it('clears the direction and preview on back and requires a new choice', () => {
    const go = model()
    for (const e of ['practice','single','supported','watch','taught','clear','vertical','camera'] as const) go(e)
    const back = go('coachBack')
    expect(back).toMatchObject({phase: 'target', camera: false})
    expect(back.axis).toBeUndefined()
    go('clear')
    expect(go('start').phase).toBe('prepare')
    go('coachBack')
    expect(go('coachBack')).toMatchObject({phase:'example', lesson:'watchEnd'})
  })

  it('keeps an interrupted help screen quiet regardless of the preceding step', () => {
    const steps = ['practice','single','supported','gettingUp','watch','nextExample','taught','clear'] as const
    for (let size = 1; size <= steps.length; size++) {
      const go = model()
      for (const step of steps.slice(0, size)) go(step)
      const help = go('unwell')
      expect(help).toMatchObject({phase:'unwell', last:prior, camera:false})
      expect(help.pattern).toBeUndefined()
      for (const e of [...steps, 'rewatch','finishLesson','coachBack','resume','tick'] as const)
        expect(go(e, 100_000)).toBe(help)
    }
  })
})

describe('movement coaching after confirmation', () => {
  for (const axis of ['horizontal','vertical'] as const) {
    const first = axis === 'horizontal' ? 'coachTurn' : 'coachNod'
    const second = axis === 'horizontal' ? 'otherTurn' : 'otherNod'
    function start(camera: boolean) {
      const go = model()
      for (const e of ['practice','single','supported','watch','taught','clear',axis] as const) go(e)
      if (camera) {
        go('camera')
        go({type:'tracking', status:'live'})
      }
      expect(cueFor(go('start'))).toBe(camera ? 'findCentre' : first)
      return go
    }

    it('delivers paced ' + axis + ' cues offline without camera estimates', () => {
      const go = start(false)
      expect(cueFor(go('tick', 9900))).toBe(first)
      expect(cueFor(go('tick', 10001))).toBe(second)
      expect(cueFor(go('tick', 20001))).toBe('restHead')
      expect(cueFor(go('tick', 30001))).toBe('clarity')
      expect(cueFor(go('clear', 45000))).toBe(first)
    })
    it('protects a pacing caution from the halfway cue for ' + axis, () => {
      const go = start(true)
      go('coaching')
      go({type:'movement', stage:'ready', cycles:0, moving:false}, 750)
      go({type:'movement', stage:'away', cycles:0, moving:true}, 1400)
      go({type:'movement', stage:'alternate', cycles:1, moving:false}, 2000)
      expect(cueFor(go('slower', 9900))).toBe('slower')
      expect(cueFor(go('tick', 10_000))).toBe('slower')
      expect(cueFor(go('tick', 12_000))).toBe('comfortablePace')
      expect(cueFor(go('tick', 20_100))).toBe('restHead')
    })
    it('uses a new ' + axis + ' return for each follow-up and never asks to catch up', () => {
      const go = start(true)
      go({type:'movement', stage:'ready', cycles:0, moving:false}, 900)
      expect(cueFor(go('tick', 3000))).toBe(axis === 'horizontal' ? 'smallTurn' : 'smallNod')
      go({type:'movement', stage:'away', cycles:0, moving:true}, 6100)
      go({type:'movement', stage:'alternate', cycles:1, moving:false}, 6800)
      expect(cueFor(go('tick', 8000))).toBe('otherWay')
      expect(go('tick', 30000)).toMatchObject({ phase: 'clarity', tracking: 'off', trackedMs: 20_000 })
      const waiting = go('clear', 40000)
      expect(waiting).toMatchObject({ phase: 'cameraConnect', originMs: null, tracking: 'loading' })
      expect(go('tick', 40500)).toBe(waiting)
      expect(cueFor(go({ type: 'tracking', status: 'live' }, 41000))).toBe('findCentre')
      go({type:'movement', stage:'ready', cycles:1, moving:false}, 41700)
      expect(cueFor(go('tick', 43999))).toBe('findCentre')
      expect(cueFor(go('tick', 44000))).toBe(axis === 'horizontal' ? 'smallTurn' : 'smallNod')
      expect(cueFor(go('tick', 51000))).toBe('comfortablePace')
      expect(cueFor(go({type:'movement', stage:'alternate', cycles:2, moving:false},51500))).toBe('comfortablePace')
    })
    it('avoids a second ' + axis + ' movement request on tracking loss or a delayed prompt', () => {
      for (const status of ['lost','timed'] as const) {
        const go = start(true)
        go({type:'movement', cycles:1, moving:false}, 5000)
        go({ type: 'tracking', status, issue:'tracking' }, 7000)
        expect(cueFor(go('tick', 10010))).toBe('restHead')
      }
      expect(start(false)('tick', 18000).secondCue).toBeUndefined()
    })
  }
})

describe('illustrations and camera input', () => {
  it('shows each direction on one axis only and returns to neutral', () => {
    const zero = { yaw:0, pitch:0 }
    for (const step of ['watchTurn','watchNod'] as const) {
      const frames = Array.from({length:121},(_,i)=>examplePose(step, i*100))
      expect(frames[0]).toEqual(zero)
      expect(examplePose(step, LESSON_STEP_MS)).toEqual(zero)
      expect(examplePose(step, Number.NaN)).toEqual(zero)
      const main = step === 'watchTurn' ? 'yaw' : 'pitch'
      const other = main === 'yaw' ? 'pitch' : 'yaw'
      expect(frames.every(p=>p[other]===0)).toBe(true)
      expect(frames.some(p=>p[main]>10)).toBe(true)
      expect(frames.some(p=>p[main]<-10)).toBe(true)
      expect(frames.every((p,i)=>i===0||Math.abs(p[main]-frames[i-1][main])<2)).toBe(true)
    }
    expect(examplePose('watchEnd', 4000)).toEqual(zero)
  })
  it('mirrors fresh yaw only, never guesses missing data', () => {
    const pose = { timestampMs: 500, smoothedYawDeg: 12, smoothedPitchDeg: 4 } as MotionSample
    expect(mirrorPose(pose, 530)).toEqual({yaw:-12,pitch:4})
    for (const stale of [499,751]) expect(mirrorPose(pose, stale)).toEqual({yaw:0,pitch:0})
    expect(mirrorPose(undefined, 530)).toEqual({yaw:0,pitch:0})
  })
})
