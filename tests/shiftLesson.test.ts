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
