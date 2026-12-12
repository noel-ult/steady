import { describe, expect, it } from 'vitest'
import type { MotionSample } from '../src/vision/angles'
import { MotionStats } from '../src/vision/motionStats'

function frame(timestampMs: number, values: Partial<MotionSample> = {}): MotionSample {
  return {
    timestampMs, yawDeg: 0, pitchDeg: 0, smoothedYawDeg: 0, smoothedPitchDeg: 0,
    filteredSpeedDps: 0, totalSpeedDps: 0, yawSpeedDps: 0, swayDeg: 0,
    ...values,
  }
}

describe('practice motion statistics', () => {
  it('distinguishes no evidence, isolated frames and measured stillness', () => {
    const stats = new MotionStats()
    const empty = {
      observedMs: 0, samples: 0, yaw: null, pitch: null, roll: null,
      meanSpeed: null, peakSpeed: null, mean3dSpeed: null, meanSpread: null,
    }
    expect(stats.snapshot()).toEqual(empty)
    stats.observe(frame(0, { filteredSpeedDps: 30, totalSpeedDps: 40 }))
    stats.interrupt()
    stats.observe(frame(70, { filteredSpeedDps: 60, totalSpeedDps: 80 }))
    expect(stats.snapshot()).toEqual({ ...empty, samples: 2 })
    stats.observe(frame(150))
    expect(stats.snapshot()).toEqual({
      observedMs: 80, samples: 3,
      yaw: { span: 0, meanSpeed: 0 }, pitch: { span: 0, meanSpeed: 0 }, roll: null,
      meanSpeed: 0, peakSpeed: 0, mean3dSpeed: 0, meanSpread: null,
    })
  })

  it('weights rates by elapsed time and includes travel in both directions', () => {
    const stats = new MotionStats()
    stats.observe(frame(0, { smoothedYawDeg: 10, smoothedPitchDeg: 2, smoothedRollDeg: -2,
      filteredSpeedDps: 999, totalSpeedDps: 1000 }))
    stats.observe(frame(100, { smoothedYawDeg: 14, smoothedPitchDeg: -1, smoothedRollDeg: 4,
      filteredSpeedDps: 50, totalSpeedDps: 75 }))
    stats.observe(frame(300, { smoothedYawDeg: 12, smoothedPitchDeg: -2, smoothedRollDeg: 0,
      filteredSpeedDps: 10, totalSpeedDps: 30 }))
    const result = stats.snapshot()
    expect(result.observedMs).toBe(300)
    expect(result.yaw).toEqual({ span: 4, meanSpeed: 20 })
    expect(result.pitch).toEqual({ span: 4, meanSpeed: 40 / 3 })
    expect(result.roll).toEqual({ span: 6, meanSpeed: 100 / 3 })
    expect(result.meanSpeed).toBeCloseTo(70 / 3)
    expect(result.peakSpeed).toBe(50)
    expect(result.mean3dSpeed).toBeCloseTo(45)
  })

  it('wraps yaw and roll while leaving pitch linear', () => {
    const stats = new MotionStats()
    for (const [i, angle] of [179, -179, -178, 178].entries()) {
      stats.observe(frame(i * 100, { smoothedYawDeg: angle, smoothedRollDeg: -angle, smoothedPitchDeg: i }))
    }
    const { yaw, roll, pitch } = stats.snapshot()
    expect(yaw).toEqual({ span: 4, meanSpeed: 70 / 3 })
    expect(roll).toEqual(yaw)
    expect(pitch).toEqual({ span: 3, meanSpeed: 10 })
  })

  it('breaks only roll when optional roll is absent or invalid', () => {
    const stats = new MotionStats()
    for (const [i, value] of [1, 5, undefined, 60, NaN, -60, -62, 181, 50].entries()) {
      stats.observe(frame(i * 100, { smoothedYawDeg: i, smoothedRollDeg: value }))
    }
    const result = stats.snapshot()
    expect(result.samples).toBe(9)
    expect(result.observedMs).toBe(800)
    expect(result.yaw).toEqual({ span: 8, meanSpeed: 10 })
    expect(result.roll).toEqual({ span: 4, meanSpeed: 30 })
  })

  it('never combines extrema, travel or speeds across gaps or explicit breaks', () => {
    const stats = new MotionStats()
    stats.observe(frame(10, { smoothedYawDeg: -45 }))
    stats.observe(frame(260, { smoothedYawDeg: -40, filteredSpeedDps: 20 }))
    const first = stats.snapshot()
    stats.observe(frame(511, { smoothedYawDeg: 40, filteredSpeedDps: 999 }))
    stats.observe(frame(611, { smoothedYawDeg: 42, filteredSpeedDps: 20 }))
    stats.interrupt()
    stats.interrupt()
    stats.observe(frame(661, { smoothedYawDeg: -20, filteredSpeedDps: 888 }))
    stats.observe(frame(861, { smoothedYawDeg: -26, filteredSpeedDps: 30 }))
    const result = stats.snapshot()
    expect(result.observedMs).toBe(550)
    expect(result.yaw?.span).toBe(6)
    expect(result.yaw?.meanSpeed).toBeCloseTo(13 / .55)
    expect(result.peakSpeed).toBe(30)
    expect(result.meanSpeed).toBeCloseTo(13000 / 550)
    expect(first.yaw).toEqual({ span: 5, meanSpeed: 20 })
    expect(first.samples).toBe(2)
  })

  it.each([8, 10, 15])('measures equivalent trajectories at %i fps', fps => {
    const stats = new MotionStats()
    for (let i = 0; i <= fps; i++) {
      stats.observe(frame(i * 1000 / fps, { smoothedPitchDeg: i * 18 / fps, smoothedRollDeg: -i * 3 / fps,
        filteredSpeedDps: 18, totalSpeedDps: 19, swayDeg: 2.75 }))
    }
    const result = stats.snapshot()
    expect(result.observedMs).toBeCloseTo(1000)
    expect(result.pitch?.span).toBeCloseTo(18)
    expect(result.pitch?.meanSpeed).toBeCloseTo(18)
    expect(result.roll?.meanSpeed).toBeCloseTo(3)
    expect(result.meanSpeed).toBeCloseTo(18)
    expect(result.mean3dSpeed).toBeCloseTo(19)
    expect(result.meanSpread).toBeCloseTo(2.75)
  })

  it('weights just the part of each interval after the spread window has warmed up', () => {
    const stats = new MotionStats()
    for (const t of [0, 200, 400, 600]) stats.observe(frame(t, { swayDeg: 90 }))
    expect(stats.snapshot().meanSpread).toBeNull()
    stats.observe(frame(700, { swayDeg: 1 }))
    stats.interrupt()
    for (const t of [750, 950, 1150, 1300]) stats.observe(frame(t, { swayDeg: 90 }))
    expect(stats.snapshot().meanSpread).toBe(1)
    // Only the last 150 ms of this 200 ms interval count.
    stats.observe(frame(1500, { swayDeg: 3 }))
    expect(stats.snapshot().meanSpread).toBeCloseTo((100 * 1 + 150 * 3) / 250)
    stats.observe(frame(1800, { swayDeg: 90 }))
    stats.observe(frame(2050, { swayDeg: 90 }))
    expect(stats.snapshot().meanSpread).toBeCloseTo(2.2)
  })

  it.each([
    { timestampMs: -1 }, { timestampMs: NaN }, { timestampMs: Infinity },
    { timestampMs: 100 }, { timestampMs: 99 }, { yawDeg: -181 }, { pitchDeg: 91 },
    { smoothedYawDeg: NaN }, { smoothedPitchDeg: -95 }, { totalSpeedDps: Infinity },
    { filteredSpeedDps: NaN }, { filteredSpeedDps: -10 }, { yawSpeedDps: NaN }, { swayDeg: -1 },
  ])('drops invalid frames and interrupts continuity for %o', bad => {
    const stats = new MotionStats()
    stats.observe(frame(0))
    stats.observe(frame(100, { smoothedYawDeg: 1 }))
    stats.observe(frame(150, bad))
    stats.observe(frame(200, { smoothedYawDeg: 36, filteredSpeedDps: 70 }))
    stats.observe(frame(300, { smoothedYawDeg: 38 }))
    expect(stats.snapshot()).toMatchObject({
      samples: 4, observedMs: 200, yaw: { span: 2, meanSpeed: 15 }, peakSpeed: 0,
    })
  })

  it('cannot count an earlier segment a second time when frames are replayed', () => {
    const stats = new MotionStats()
    for (const t of [0, 100, 200, 20, 120, 200, 220, 320]) stats.observe(frame(t))
    expect(stats.snapshot()).toMatchObject({ observedMs: 300, samples: 5 })
  })
})
