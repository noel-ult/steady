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

  it('converts elapsed time to whole remaining seconds', () => {
    expect(clockText(remainingSeconds(120000, 0))).toBe('02:00')
    expect(clockText(remainingSeconds(120000, 18_010))).toBe('01:42')
    expect(clockText(remainingSeconds(120000, 125_000))).toBe('00:00')
  })
})

describe('transition and interruptions', () => {
  it('never gives a standing instruction until an explicit check', () => {
    const go = session()
    expect(go('standing').phase).toBe('feet')
    expect(go('steady',500).phase).toBe('feet')
    expect(go('tick',14_999).phase).toBe('feet')
    expect(go('tick',15_000).phase).toBe('settle')
    expect(go('tick',30_000).phase).toBe('check')
    expect(go('tick',300_000).phase).toBe('check')
    expect(go('steady',310_000).phase).toBe('rise')
    expect(go('hidden',315_000).phase).toBe('check')
    expect(go('home',330_000).last).toMatchObject({mode:'standing',activeSeconds:30,outcome:'completed'})
  })

  it.each([14_000,29_000])('freezes on screen lock at %i ms', at => {
    const go = session()
    go('standing')
    go('hidden',at)
    expect(go('tick',90_000)).toMatchObject({elapsedMs:at, paused:true})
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
    }
    const interrupted = go('unwell', 2000)
    expect(interrupted).toMatchObject({phase:'unwell', camera:false, tracking:'off', last:{outcome:'unwell', activeSeconds:2}})
    for (const event of ['resume','start','tick','steady','camera','earlyRest','standing','practice'] as const) {
      expect(go(event,190000)).toBe(interrupted)
    }
    expect(go({type:'tracking',status:'live'},200000)).toBe(interrupted)
    expect(go('home',201000).phase).toBe('home')
  })
})
