import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { displayPose, nearestStill, sheetSize, stillPoses } from '../src/vision/coachHead'

describe('3D guidance display', () => {
  it('keeps the handedness and sign of both input angles within the framing limits', () => {
    expect(displayPose({ yaw: 13.04, pitch: -4.78 })).toEqual({ yaw: 13, pitch: -4.8 })
    expect(displayPose({ yaw: -40, pitch: 60 })).toEqual({ yaw: -30, pitch: 20 })
  })

  it('uses a centred portrait instead of non-finite coordinates', () => {
    const pose = displayPose({ yaw: NaN, pitch: Infinity })
    expect(pose).toEqual({ yaw: 0, pitch: 0 })
    expect(nearestStill(pose)).toBe(0)
  })

  it('keeps illustrated vertical gaze independent of pitch and absent on a plain camera pose', () => {
    const head = { yaw: 0, pitch: -12 }
    expect(displayPose(head)).not.toHaveProperty('gazePitch')
    expect(displayPose({ ...head, gazePitch: Infinity })).toEqual({ ...head, gazePitch: 0 })
    expect(displayPose({ ...head, gazePitch: 23 })).toEqual({ ...head, gazePitch: 20 })
    expect(displayPose({ ...head, gazePitch: -12.48 })).toEqual({ ...head, gazePitch: -12.5 })
  })

  it('maps the entire fallback sheet to the rendered poses', () => {
    expect(stillPoses.length).toBe(sheetSize ** 2)
    for (const [index, pose] of stillPoses.entries()) {
      expect(nearestStill(pose)).toBe(index)
    }
    expect(stillPoses[nearestStill({ yaw: -14, pitch: 0.8 })]).toEqual({ yaw: -15, pitch: 0 })
    expect(stillPoses[nearestStill({ yaw: 1, pitch: 7 })]).toEqual({ yaw: 0, pitch: 6 })
  })

  it('keeps a noisy midpoint from making the fallback portrait flicker', () => {
    const indices: number[] = []
    let previous = -1
    for (const yaw of [0, 2.6, 2.4, 2.8, 3.4, 2.3, 2.7, 1.6]) {
      previous = nearestStill({ yaw, pitch: 0 }, previous)
      indices.push(stillPoses[previous].yaw)
    }
    expect(indices).toEqual([0, 0, 0, 0, 5, 5, 5, 0])
  })

  it('ships the GLB checked for these shaders and the WebP fallback assets', () => {
    const model = readFileSync('public/coach/head.glb')
    expect(createHash('sha256').update(model).digest('hex'))
      .toBe('717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c')
    for (const name of ['centre', 'poses', 'example']) {
      const data = readFileSync('public/coach/' + name + '.webp')
      expect(data.toString('ascii', 8, 12)).toBe('WEBP')
      expect(data.readUInt32LE(4)).toBe(data.length - 8)
    }
    expect(readFileSync('public/coach/poses.webp').equals(readFileSync('public/coach/example.webp'))).toBe(false)
  })
})
