import { describe, it, expect } from 'vitest'
import { createPacer } from '../src/session/pacing'
import { sampleTrace } from '../src/vision/sampleTrace'

function point(timestampMs: number, filteredSpeedDps: number) {
  return { timestampMs, filteredSpeedDps, yawDeg:0, pitchDeg:0, smoothedYawDeg:0, smoothedPitchDeg:0,
    swayDeg:0, totalSpeedDps:filteredSpeedDps, yawSpeedDps:filteredSpeedDps }
}

describe('pacing', () => {
  it('needs 300 ms of sustained motion and rejects spikes and frame gaps', () => {
    const step = createPacer()
    for (const [t,v] of [[0,45],[100,90],[200,10],[300,52],[500,53],[800,56],[950,60],[1099,51]]) {
      expect(step(point(t,v))).toBeNull()
    }
    expect(step(point(1100,51))).toBe('slower')
  })

  it('waits for low motion and a five-second cooldown before another cue', () => {
    const step = createPacer()
    const events = []
    for (let t = 0; t <= 5500; t += 100) {
      const speed = t < 500 || t >= 4300 ? 60 : 25
      if (step(point(t,speed)) === 'slower') events.push(t)
    }
    expect(events).toEqual([300,5300])
  })

  it('does not rearm at 36 degrees per second', () => {
    const step = createPacer()
    let cues = 0
    for (let t = 0; t <= 6500; t += 100) {
      if (step(point(t,t < 500 || t > 5600 ? 60 : 36)) === 'slower') cues++
    }
    expect(cues).toBe(1)
  })

  it('resets sustained motion on loss without forgetting the previous cue', () => {
    const step = createPacer()
    step(point(0, 60))
    step(point(200, 60))
    step(null)
    expect(step(point(300, 60))).toBeNull()
    step(point(500, 60))
    expect(step(point(600, 60))).toBe('slower')
    step(null)
    for (let t = 700; t < 5_600; t += 100) {
      expect(step(point(t, t < 4_700 ? 10 : 60))).toBeNull()
    }
    expect(step(point(5_600, 60))).toBe('slower')
  })

  it('runs the same decision path for both fast passages in the sample', () => {
    const step = createPacer()
    const events = []
    for (const sample of sampleTrace()) {
      const action = step(sample)
      if (action) events.push([action, sample.timestampMs])
      if (action === 'earlyRest') break
    }
    expect(events).toEqual([['slower',2500],['slower',7500],['earlyRest',8400]])
  })
})
