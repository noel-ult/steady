import { describe, expect, it } from 'vitest'
import { initialSession, reduceSession, slowerVisible, type Intent, type Session } from '../src/session/machine'
import { clockText, remainingSeconds } from '../src/session/clock'
import { intentions } from '../src/types'

function session() {
  let current = initialSession()
  return (action: Exclude<Intent['type'], 'tracking' | 'movement' | 'shiftStage' | 'selectSkill'> | Intent, now = 0): Session => {
    const event = typeof action === 'string' ? { type: action } : action
    return current = reduceSession(current, { ...event, now })
  }
}

function reachSetup(go: ReturnType<typeof session>) {
  for (const event of ['practice', 'single', 'supported', 'watch', 'taught', 'clear'] as const) go(event)
}

describe('seated practice', () => {
  it('prevents a delayed camera callback from overstating later round coverage', () => {
    const go = session()
    reachSetup(go)
    go('horizontal')
    go('camera')
    go({ type: 'tracking', status: 'live' })
    go('start')
    go('tick', 29_000)
    go({ type: 'tracking', status: 'lost' }, 90_000)
    go({ type: 'tracking', status: 'timed' }, 90_100)
    expect(go('tick', 90_200)).toMatchObject({ phase: 'clarity', elapsedMs: 30_000, trackedMs: 20_000 })
    expect(go('clear', 90_500).phase).toBe('nextSkill')
    go('startSkill', 90_500)
    go('tick', 120_500)
    expect(go('restNow', 125_000).last).toMatchObject({ activeSeconds: 60, trackedSeconds: 20 })
  })

  it('limits a delayed timer to the first check-in and waits for a fresh response', () => {
    const go = session()
    reachSetup(go)
    expect(go('start').phase).toBe('prepare')
    go('vertical')
    go('start')
    expect(go('horizontal', 1_000).axis).toBe('vertical')
    const check = go('tick', 160_000)
    expect(check).toMatchObject({ phase: 'clarity', elapsedMs: 30_000, originMs: null })
    for (const event of ['resume', 'tick', 'camera', 'steady', 'well', 'start'] as const) {
      expect(go(event, 220_000)).toBe(check)
    }
    expect(go('clear', 300_000)).toMatchObject({phase: 'focus', axis: 'vertical', elapsedMs: 30_000})
    expect(go('tick', 330_000).phase).toBe('clarity')
    expect(go('restNow', 400_000)).toMatchObject({
      phase: 'done', camera: false, last: { outcome: 'stopped', activeSeconds: 60 },
    })
  })

  it('counts measured returns only on live focus and keeps check-in time out of history', () => {
    const go = session()
    const measured = { type: 'movement', cycles: 3, moving: true } as const
    reachSetup(go)
    go('horizontal')
    go('camera')
    go({type: 'tracking', status: 'live'})
    expect(go(measured).cycles).toBe(0)
    go('start')
    expect(go(measured, 5_000)).toMatchObject({ cycles: 3, moving: true })
    expect(go('tick', 20_000).moving).toBe(false)
    expect(go({ ...measured, cycles: 6 }, 24_000).cycles).toBe(3)
    const waiting = go('tick', 35_000)
    expect(waiting).toMatchObject({ phase: 'clarity', cycles: 3, trackedMs: 20_000, tracking: 'off' })
    expect(go({ type: 'tracking', status: 'live' }, 40_000)).toBe(waiting)
    expect(go('clear', 60_000).tracking).toBe('loading')
    go({type: 'tracking', status: 'live'}, 62_000)
    expect(go('unwell', 65_000).last).toEqual({
      mode: 'practice', outcome: 'unwell', activeSeconds: 33, trackedSeconds: 23, cycles: 3, slowerCueCount: 0,
    })
  })

  it('waits for Start and runs exactly four blocks of focus and rest', () => {
    const go = session()
    reachSetup(go)
    expect(go('start').phase).toBe('prepare')
    go('horizontal')
    expect(go('tick', 100_000).phase).toBe('prepare')
    expect(go('start', 100_000).tracking).toBe('timed')
    for (const offset of [100_000,130_000,160_000,190_000]) {
      expect(go('tick', offset).phase).toBe('focus')
      expect(go('tick', offset + 19_999).phase).toBe('focus')
      expect(go('tick', offset + 20_000).phase).toBe('rest')
      const waiting = go('tick', offset + 30_000)
      expect(waiting).toMatchObject({ phase: 'clarity', originMs: null })
      expect(go('start', offset + 30_000)).toBe(waiting)
      go('clear', offset + 30_000)
    }
    expect(go('tick', 224_500)).toMatchObject({phase:'done', camera:false,
      last: { mode: 'practice', activeSeconds:120, slowerCueCount:0, trackedSeconds:0, outcome:'completed' }})
  })

  it('supports an immediate timed start during a pending grant and ignores the late result', () => {
    const go = session()
    reachSetup(go)
    go('horizontal')
    go('camera')
    expect(go('start', 500)).toMatchObject({ camera:false, tracking:'timed', phase:'focus' })
    expect(go({ type:'tracking',status:'live' }, 1000).tracking).toBe('timed')
  })

  it('a demonstration cue needs explicit opt-in, live tracking and a focus block', () => {
    const go = session()
    reachSetup(go)
    go('horizontal')
    go('camera')
    go({ type:'tracking', status:'live' })
    go('start', 1000)
    expect(go('slower', 1100).cueCount).toBe(0)
    go('coaching', 1200)
    expect(slowerVisible(go('slower', 1700))).toBe(true)
    expect(slowerVisible(go('tick', 3700))).toBe(false)
    expect(go('earlyRest', 4200)).toMatchObject({phase:'rest', earlyRest:true})
    expect(go('slower', 5900).cueCount).toBe(1)
    expect(go('tick',31000)).toMatchObject({phase:'clarity', earlyRest:false})
    go('clear',31_000)
    go({ type:'tracking',status:'live' },31_000)
    go({ type:'tracking',status:'lost',issue:'tracking' },32000)
    expect(go('slower',33000).cueCount).toBe(1)
    go({ type:'tracking',status:'timed',issue:'tracking' },34000)
    for (const now of [61_000,91_000,121_000]) {
      go('tick',now)
      if (go('clear', now).phase === 'nextSkill') go('startSkill', now)
    }
    expect(go('tick',121000).last).toMatchObject({activeSeconds:120,trackedSeconds:4.2,slowerCueCount:1})
  })

  it('ends late cues at rest and never carries them into another block', () => {
    const go = session()
    go('coaching')
    reachSetup(go)
    go('horizontal')
    go('camera')
    go({ type:'tracking', status:'live' })
    go('start')
    // With no reference the guide asks for rest, which blocks all pace cues.
    go({ type: 'movement', stage: 'ready', cycles: 0, moving: false }, 900)
    expect(slowerVisible(go('slower',19_900))).toBe(true)
    expect(slowerVisible(go('tick',20_000))).toBe(false)
    expect(go('earlyRest',20_100).earlyRest).toBe(false)
    expect(slowerVisible(go('tick',30_000))).toBe(false)
  })

  it('excludes camera setup and paused time from both tracking and activity durations', () => {
    const go = session()
    reachSetup(go)
    go('horizontal')
    go('camera')
    go({ type: 'tracking', status: 'live' }, 1_000)
    go('start', 3_000)
    go('pause', 11_000)
    expect(go('tick', 85_000)).toMatchObject({phase:'focus', paused:true, elapsedMs:8000, tracking:'off'})
    expect(go('resume', 86_000).tracking).toBe('loading')
    go({ type: 'tracking', status: 'live' }, 87_000)
    expect(go('home', 93_000).last).toMatchObject({activeSeconds:15,trackedSeconds:14,outcome:'stopped'})
  })

  it('keeps the VOR background still before and after tracking loss, including subsequent rounds', () => {
    const go = session()
    reachSetup(go)
    go('horizontal')
    go('camera')
    go({ type: 'tracking', status: 'live' })
    expect(go('leaves').leaves).toBe(false)
    expect(go('start').leaves).toBe(false)
    expect(go('leaves', 1_000).leaves).toBe(false)
    expect(go({ type: 'tracking', status: 'lost' }, 2_000).leaves).toBe(false)
    expect(go('leaves', 3_000).leaves).toBe(false)
    expect(go({ type: 'tracking', status: 'live' }, 4_000).leaves).toBe(false)
    go('tick', 20_000)
    expect(go('leaves', 21_000).leaves).toBe(false)
    go('tick', 30_000)
    go('clear', 30_000)
    go({ type: 'tracking', status: 'live' }, 30_000)
    expect(go('leaves', 31_000).leaves).toBe(false)
    expect(go('still', 32_000).leaves).toBe(false)
    go('leaves', 33_000)
    expect(go({ type: 'tracking', status: 'timed' }, 34_000)).toMatchObject({ camera: false, leaves: false })
    expect(go('leaves', 35_000).leaves).toBe(false)
  })

  it('keeps the real session summary when a demo replaces live practice and finishes', () => {
    const go = session()
    reachSetup(go)
    go('horizontal')
    go('camera')
    go({ type: 'tracking', status: 'live' })
    go('start', 1_000)
    const demo = go('demo', 9_000)
    expect(demo).toMatchObject({
      phase: 'focus', demo: true, tracking: 'loading', elapsedMs: 0, leaves: true,
      last: { mode: 'practice', outcome: 'stopped', activeSeconds: 8, trackedSeconds: 8 },
    })
    go({ type: 'tracking', status: 'live' }, 9_500)
    expect(go('tick', 129_000)).toMatchObject({ phase: 'done', tracking: 'off', demo: true, leaves: false })
    expect(go('home', 130_000).last).toBe(demo.last)
  })

  it('preserves a demo choice across a brief gap, including Hide and display preferences', () => {
    const go = session()
    go('demo')
    go({ type: 'tracking', status: 'live' }, 500)
    expect(go({ type: 'tracking', status: 'lost' }, 2_500).tracking).toBe('lost')
    expect(go({ type: 'tracking', status: 'live' }, 2_900).leaves).toBe(true)
    expect(go('leaves', 3_000).leaves).toBe(false)
    go({ type: 'tracking', status: 'lost' }, 3_400)
    expect(go({ type: 'tracking', status: 'live' }, 3_800).leaves).toBe(false)
    go('leaves', 4_000)
    go({ type: 'tracking', status: 'lost' }, 4_500)
    go('still', 4_600)
    expect(go({ type: 'tracking', status: 'live' }, 4_900).leaves).toBe(false)
    go('leaves', 5_000)
    expect(go({ type: 'tracking', status: 'timed', issue: 'tracking' }, 7_500)).toMatchObject({
      camera: false, tracking: 'timed', leaves: false,
    })
  })

  it.each(['demo', 'unwell', 'home'] as const)('stops a demo via %s without creating a practice record', exit => {
    const go = session()
    go('demo')
    go({ type: 'tracking', status: 'live' }, 1_000)
    expect(go('coaching', 1_100).coaching).toBe(true)
    const end = go(exit, 8_000)
    expect(end).toMatchObject({
      phase: exit === 'unwell' ? 'unwell' : 'home', demo: false, camera: false, tracking: 'off', leaves: false, coaching: false,
    })
    expect(end.last).toBeUndefined()
    expect(go({ type: 'tracking', status: 'live' }, 8_500)).toBe(end)
  })

  it('converts elapsed time to whole remaining seconds', () => {
    expect(clockText(remainingSeconds(120000, 0))).toBe('02:00')
    expect(clockText(remainingSeconds(120000, 18_010))).toBe('01:42')
    expect(clockText(remainingSeconds(120000, 125_000))).toBe('00:00')
  })
})

describe('transition and interruptions', () => {
  it('treats camera movement as descriptive only and never completes a guide after an interruption', () => {
    const go = session()
    go('walk')
    go('camera')
    go({type:'tracking', status:'live'})
    const motion = { type: 'movement', cycles: 9, moving: true } as const
    expect(go(motion)).toMatchObject({ phase:'seated', moving:true, cycles:0, originMs:null })
    expect(go('tick', 60_000).phase).toBe('seated')
    go('well', 60_000)
    const waiting = go('tick', 91_000)
    expect(waiting).toMatchObject({ phase:'check', camera:true })
    expect(waiting.last).toBeUndefined()
    expect(go(motion, 92_000).phase).toBe('check')
    expect(go('well', 95_000).phase).toBe('check')
    go('steady', 99_000)
    expect(go('followUp', 113_000).phase).toBe('afterRise')
    expect(go('cameraOff', 143_000)).toMatchObject({ phase:'afterRise', camera:false, moving:false })
    expect(go('unwell', 150_000).last).toEqual({
      mode:'standing', outcome:'unwell', activeSeconds:30, trackedSeconds:0, slowerCueCount:0,
    })
  })

  it('turns off the optional standing camera on hide and discards pending approvals', () => {
    const go = session()
    go('water')
    go('camera')
    go('well', 0)
    const hidden = go('hidden', 4_000)
    expect(hidden).toMatchObject({ paused:true, camera:false, tracking:'off' })
    expect(go({type:'tracking',status:'live'}, 5_000)).toBe(hidden)
    expect(go('resume', 10_000)).toMatchObject({ camera:false, phase:'buffer' })
    expect(go('tick', 36_000).phase).toBe('check')
    expect(go('home', 40_000).last?.outcome).toBe('stopped')
  })
  it.each(intentions)('checks symptoms before %s and waits for confirmation after 30 active seconds', intention => {
    const go = session()
    const choose = go('standing')
    expect(choose).toMatchObject({ phase: 'choose', originMs: null })
    expect(go('steady', 500)).toBe(choose)
    expect(go('tick', 60_000)).toBe(choose)
    const seated = go(intention, 60_000)
    expect(seated).toMatchObject({ phase: 'seated', intention })
    expect(go('steady', 60_000)).toBe(seated)
    expect(go('well', 60_000)).toMatchObject({ phase: 'buffer', intention })
    expect(go('steady', 65_000).phase).toBe('buffer')
    expect(go('tick', 74_999).phase).toBe('buffer')
    expect(go('tick', 75_000).phase).toBe('settle')
    expect(go('steady', 89_999).phase).toBe('settle')
    expect(go('tick', 90_000)).toMatchObject({ phase: 'check', intention })
    expect(go('tick', 300_000).phase).toBe('check')
    expect(go('steady', 310_000)).toMatchObject({ phase: 'rise', intention })
    expect(go('hidden', 315_000).phase).toBe('afterRise')
    expect(go('steady', 320_000).phase).toBe('afterRise')
    const home = go('reportedOkay', 330_000)
    expect(home.phase).toBe('home')
    expect(home.intention).toBeUndefined()
    expect(home.last).toMatchObject({ mode: 'standing', activeSeconds: 30, outcome: 'completed' })
    expect(home.last).not.toHaveProperty('intention')
  })

  it.each(intentions)('locks the spoken intention %s from Home', intention => {
    const go = session()
    const seated = go(intention)
    expect(seated).toMatchObject({ phase: 'seated', intention })
    expect(go('tick', 5_000)).toBe(seated)
    expect(go('well', 5_000)).toMatchObject({ phase: 'buffer', intention })
    for (const time of [6_000, 20_000, 35_000]) {
      const step = go('tick', time)
      for (const event of [...intentions, 'practice', 'standing', 'demo'] as const)
        expect(go(event, time)).toBe(step)
    }
    expect(go('tick', 35_000)).toMatchObject({ phase: 'check', intention })
  })

  it('leaves a completed practice intact when the user exits before picking an intention', () => {
    const go = session()
    reachSetup(go)
    go('horizontal')
    go('start')
    for (const now of [30_000,60_000,90_000,120_000]) {
      go('tick', now)
      go('clear', now)
    }
    const completed = go('tick', 120_000).last
    expect(completed?.outcome).toBe('completed')
    go('home', 121_000)
    go('standing', 122_000)
    expect(go('unwell', 135_000).last).toBe(completed)
    expect(go('water', 136_000).phase).toBe('unwell')
  })

  it.each([14_000,29_000])('freezes on screen lock at %i ms', at => {
    const go = session()
    go('standing')
    go('restroom')
    go('well')
    go('hidden',at)
    expect(go('tick',90_000)).toMatchObject({elapsedMs:at, paused:true, intention:'restroom'})
    go('resume',100_000)
    expect(go('tick',101_000).phase).toBe(at === 14000 ? 'settle' : 'check')
  })

  it.each(['practice', ...intentions] as const)('Unwell invalidates %s and ignores late async work', activity => {
    const go = session()
    if (activity === 'practice') {
      reachSetup(go)
      go('horizontal')
      go('camera')
      go({type:'tracking',status:'live'})
      go('start')
      go('leaves')
    } else {
      go('standing')
      go(activity)
      go('well')
    }
    const interrupted = go('unwell', 2000)
    expect(interrupted).toMatchObject({
      phase: 'unwell', camera: false, tracking: 'off', leaves: false,
      last: { outcome: 'unwell', activeSeconds: 2 },
    })
    expect(interrupted.intention).toBeUndefined()
    expect(interrupted.last).not.toHaveProperty('intention')
    for (const event of [
      'resume', 'start', 'tick', 'steady', 'camera', 'earlyRest', 'standing', 'practice',
      'single', 'selectRoutine', 'tour', 'seatedIntro', 'startSeated', 'startSkill',
      ...intentions, 'leaves', 'demo',
    ] as const) {
      expect(go(event,190000)).toBe(interrupted)
    }
    expect(go({ type: 'selectSkill', skill: 'nod' }, 195000)).toBe(interrupted)
    expect(go({type:'tracking',status:'live'},200000)).toBe(interrupted)
    expect(go('home',201000).phase).toBe('home')
  })
})
