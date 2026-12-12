import { describe, expect, it } from 'vitest'
import { initialSession, reduceSession, slowerVisible, type Intent, type Session } from '../src/session/machine'
import { clockText, remainingSeconds } from '../src/session/clock'

function session() {
  let current = initialSession()
  return (action: Intent | Intent['type'], now = 0): Session => {
    const event = typeof action === 'string' ? { type: action } as Intent : action
    return current = reduceSession(current, { ...event, now })
  }
}

describe('seated practice', () => {
  it('waits for Start and runs exactly four blocks of focus and rest', () => {
    const go = session()
    go('practice')
    expect(go('tick', 100_000).phase).toBe('prepare')
    expect(go('start', 100_000).tracking).toBe('timed')
    for (const offset of [100_000,130_000,160_000,190_000]) {
      expect(go('tick', offset).phase).toBe('focus')
      expect(go('tick', offset + 19_999).phase).toBe('focus')
      expect(go('tick', offset + 20_000).phase).toBe('rest')
    }
    expect(go('tick', 224_500)).toMatchObject({phase:'done', camera:false,
      last: { mode: 'practice', activeSeconds:120, slowerCueCount:0, trackedSeconds:0, outcome:'completed' }})
  })

  it('supports an immediate timed start during a pending grant and ignores the late result', () => {
    const go = session()
    go('practice')
    go('camera')
    expect(go('start', 500)).toMatchObject({ camera:false, tracking:'timed', phase:'focus' })
    expect(go({ type:'tracking',status:'live' }, 1000).tracking).toBe('timed')
  })

  it('a demonstration cue needs explicit opt-in, live tracking and a focus block', () => {
    const go = session()
    go('practice')
    go('camera')
    go({ type:'tracking', status:'live' })
    go('start', 1000)
    expect(go('slower', 1100).cueCount).toBe(0)
    go('coaching', 1200)
    expect(slowerVisible(go('slower', 1700))).toBe(true)
    expect(slowerVisible(go('tick', 3700))).toBe(false)
    expect(go('earlyRest', 4200)).toMatchObject({phase:'rest', earlyRest:true})
    expect(go('slower', 5900).cueCount).toBe(1)
    expect(go('tick',31000)).toMatchObject({phase:'focus', earlyRest:false})
    go({ type:'tracking',status:'lost',issue:'tracking' },32000)
    expect(go('slower',33000).cueCount).toBe(1)
    go({ type:'tracking',status:'timed',issue:'tracking' },34000)
    expect(go('tick',121000).last).toMatchObject({activeSeconds:120,trackedSeconds:31,slowerCueCount:1})
  })

  it('ends late cues at rest and never carries them into another block', () => {
    const go = session()
    go('coaching')
    go('practice')
    go('camera')
    go({ type:'tracking', status:'live' })
    go('start')
    expect(slowerVisible(go('slower',19_900))).toBe(true)
    expect(slowerVisible(go('tick',20_000))).toBe(false)
    expect(go('earlyRest',20_100).earlyRest).toBe(false)
    expect(slowerVisible(go('tick',30_000))).toBe(false)
  })

  it('excludes camera setup and paused time from both tracking and activity durations', () => {
    const go = session()
    go('practice')
    go('camera')
    go({ type: 'tracking', status: 'live' }, 1_000)
    go('start', 3_000)
    go('pause', 11_000)
    expect(go('tick', 85_000)).toMatchObject({phase:'focus', paused:true, elapsedMs:8000, tracking:'off'})
    expect(go('resume', 86_000).tracking).toBe('loading')
    go({ type: 'tracking', status: 'live' }, 87_000)
    expect(go('home', 93_000).last).toMatchObject({activeSeconds:15,trackedSeconds:14,outcome:'stopped'})
  })

  it('requires live focus and explicit opt-in for leaves and cancels that choice on tracking loss', () => {
    const go = session()
    go('practice')
    go('camera')
    go({ type: 'tracking', status: 'live' })
    expect(go('leaves').leaves).toBe(false)
    expect(go('start').leaves).toBe(false)
    expect(go('leaves', 1_000).leaves).toBe(true)
    expect(go({ type: 'tracking', status: 'lost' }, 2_000).leaves).toBe(false)
    expect(go('leaves', 3_000).leaves).toBe(false)
    expect(go({ type: 'tracking', status: 'live' }, 4_000).leaves).toBe(false)
    go('tick', 20_000)
    expect(go('leaves', 21_000).leaves).toBe(false)
    go('tick', 30_000)
    expect(go('leaves', 31_000).leaves).toBe(true)
    expect(go('still', 32_000).leaves).toBe(false)
    go('leaves', 33_000)
    expect(go({ type: 'tracking', status: 'timed' }, 34_000)).toMatchObject({ camera: false, leaves: false })
    expect(go('leaves', 35_000).leaves).toBe(false)
  })

  it('keeps the real session summary when a demo replaces live practice and finishes', () => {
    const go = session()
    go('practice')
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
  it('starts the timer only on selection and waits for explicit confirmation after 30 active seconds', () => {
    const go = session()
    const choose = go('standing')
    expect(choose).toMatchObject({ phase: 'choose', originMs: null })
    expect(go('steady', 500)).toBe(choose)
    expect(go('tick', 60_000)).toBe(choose)
    expect(go('water', 60_000)).toMatchObject({ phase: 'buffer', intention: 'water' })
    expect(go('steady', 65_000).phase).toBe('buffer')
    expect(go('tick', 74_999).phase).toBe('buffer')
    expect(go('tick', 75_000).phase).toBe('settle')
    expect(go('steady', 89_999).phase).toBe('settle')
    expect(go('tick', 90_000)).toMatchObject({ phase: 'check', intention: 'water' })
    expect(go('tick', 300_000).phase).toBe('check')
    expect(go('steady', 310_000)).toMatchObject({ phase: 'rise', intention: 'water' })
    expect(go('hidden', 315_000).phase).toBe('check')
    const home = go('home', 330_000)
    expect(home.intention).toBeUndefined()
    expect(home.last).toMatchObject({ mode: 'standing', activeSeconds: 30, outcome: 'completed' })
    expect(home.last).not.toHaveProperty('intention')
  })

  it.each(['water', 'medicine', 'restroom'] as const)('locks the spoken intention %s from Home', intention => {
    const go = session()
    expect(go(intention, 5_000)).toMatchObject({ phase: 'buffer', intention })
    for (const time of [6_000, 20_000, 35_000]) {
      const step = go('tick', time)
      for (const event of ['water', 'medicine', 'restroom', 'practice', 'standing', 'demo'] as const)
        expect(go(event, time)).toBe(step)
    }
    expect(go('tick', 35_000)).toMatchObject({ phase: 'check', intention })
  })

  it('leaves a completed practice intact when the user exits before picking an intention', () => {
    const go = session()
    go('practice')
    go('start')
    const completed = go('tick', 120_000).last
    go('home', 121_000)
    go('standing', 122_000)
    expect(go('unwell', 135_000).last).toBe(completed)
    expect(go('water', 136_000).phase).toBe('unwell')
  })

  it.each([14_000,29_000])('freezes on screen lock at %i ms', at => {
    const go = session()
    go('standing')
    go('restroom')
    go('hidden',at)
    expect(go('tick',90_000)).toMatchObject({elapsedMs:at, paused:true, intention:'restroom'})
    go('resume',100_000)
    expect(go('tick',101_000).phase).toBe(at === 14000 ? 'settle' : 'check')
  })

  it.each(['practice','standing'] as const)('Unwell invalidates %s and ignores late async work', mode => {
    const go = session()
    go(mode)
    if (mode === 'practice') {
      go('camera')
      go({type:'tracking',status:'live'})
      go('start')
      go('leaves')
    } else {
      go('medicine')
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
      'water', 'medicine', 'restroom', 'leaves', 'demo',
    ] as const) {
      expect(go(event,190000)).toBe(interrupted)
    }
    expect(go({type:'tracking',status:'live'},200000)).toBe(interrupted)
    expect(go('home',201000).phase).toBe('home')
  })
})
