import { describe, expect, it } from 'vitest'
import { shiftExamplePose } from '../src/session/shiftLesson'
import { displayPose, nearestStill, stillPoses } from '../src/vision/coachHead'

describe('two-target illustration', () => {
  it('starts straight and looks at the left sun before turning towards it', () => {
    for (const ms of [-500, 0, 500, NaN]) {
      expect(shiftExamplePose(ms)).toEqual({ yaw: 0, pitch: 0, gazeYaw: 0 })
    }
    expect(shiftExamplePose(675)).toEqual({ yaw: 0, pitch: 0, gazeYaw: -7.5 })
    expect(shiftExamplePose(850)).toEqual({ yaw: 0, pitch: 0, gazeYaw: -15 })
    expect(shiftExamplePose(3500)).toEqual(shiftExamplePose(850))
    expect(shiftExamplePose(4350)).toEqual({ yaw: -7.5, pitch: 0, gazeYaw: -15 })
    expect(shiftExamplePose(5200)).toEqual({ yaw: -15, pitch: 0, gazeYaw: -15 })
  })

  it('moves the eyes to the right leaf first, then holds the final pose', () => {
    expect(shiftExamplePose(6400)).toEqual(shiftExamplePose(5200))
    expect(shiftExamplePose(6600)).toEqual({ yaw: -15, pitch: 0, gazeYaw: 0 })
    expect(shiftExamplePose(6800)).toEqual({ yaw: -15, pitch: 0, gazeYaw: 15 })
    expect(shiftExamplePose(9400)).toEqual(shiftExamplePose(6800))
    expect(shiftExamplePose(10450)).toEqual({ yaw: 0, pitch: 0, gazeYaw: 15 })
    for (const ms of [11500, 12000, 16000]) {
      expect(shiftExamplePose(ms)).toEqual({ yaw: 15, pitch: 0, gazeYaw: 15 })
    }
  })

  it('looks up at the high sun before the head lifts, then down at the leaf before the head lowers', () => {
    for (const [ms, gazePitch, pitch] of [
      [NaN, 0, 0], [-100, 0, 0], [500, 0, 0], [675, -6, 0],
      [850, -12, 0], [3500, -12, 0], [4350, -12, -6], [5200, -12, -12],
      [6400, -12, -12], [6600, 0, -12], [6800, 12, -12],
      [9400, 12, -12], [10450, 12, 0], [11500, 12, 12], [16000, 12, 12],
    ]) {
      const pose = shiftExamplePose(ms, 'vertical')
      expect(pose).toEqual({ yaw: 0, pitch, gazePitch })
      expect(displayPose(pose)).toEqual(pose)
      // The non-WebGL portrait follows the head only, independent of gaze.
      expect(stillPoses[nearestStill(pose)]).toEqual({ yaw: 0, pitch })
    }
  })

  it('retains the horizontal example for calls without an axis', () => {
    for (let ms = 0; ms <= 12_000; ms += 100) {
      expect(shiftExamplePose(ms, 'horizontal')).toEqual(shiftExamplePose(ms))
    }
  })

  it('keeps gaze optional, framed and independent of the fallback head pose', () => {
    const head = { yaw: -15, pitch: 0 }
    expect(displayPose(head)).not.toHaveProperty('gazeYaw')
    expect(displayPose({ ...head, gazeYaw: NaN }).gazeYaw).toBe(0)
    expect(displayPose({ ...head, gazeYaw: 80 }).gazeYaw).toBe(30)
    expect(displayPose({ ...head, gazeYaw: -13.46 }).gazeYaw).toBe(-13.5)
    expect(stillPoses[nearestStill(shiftExamplePose(7200))]).toEqual(head)
    expect(stillPoses[nearestStill(shiftExamplePose(12000))]).toEqual({ yaw: 15, pitch: 0 })
  })
})
