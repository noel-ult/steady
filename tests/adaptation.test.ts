import { describe, expect, it } from 'vitest'
import { BackgroundFilter, movementSignal } from '../src/vision/adaptation'

function fixture(saved: number | null = null) {
  const filter = new BackgroundFilter(saved)
  let time = 0
  const read = (speed = 1, sway = 0, enabled = true, dt = 100) =>
    filter.measure({ timestampMs: time += dt, filteredSpeedDps: speed, swayDeg: sway }, enabled)
  function calm(frames: number) {
    return Array.from({ length: frames }, () => read()).at(-1)!
  }
  return { filter, read, calm }
}

describe('adaptive periphery', () => {
  it('combines speed and spread, saturates smoothly and stays in bounds', () => {
    expect(movementSignal(0, 0, 2.5)).toMatchObject({ score: 0, limit: 1, low: 5, high: 10 })
    expect(movementSignal(7.5, 0, 2.5)).toMatchObject({ score: 0.5, limit: 0.5 })
    expect(movementSignal(0, 3, 2.5)).toMatchObject({ score: 1, limit: 0 })
    expect(movementSignal(200, 0, 6)).toMatchObject({ score: 1, limit: 0, high: 24 })
  })

  it('stays clear until calm, fades in, removes detail on the first large change and requires recovery', () => {
    const { read, calm, filter } = fixture()
    expect(calm(15)).toMatchObject({ state: 'settling', opacity: 0 })
    expect(calm(22)).toMatchObject({ state: 'visible', opacity: 1 })
    expect(read(7).opacity).toBeGreaterThan(0)
    expect(read(15)).toMatchObject({ state: 'reduced', opacity: 0 })
    for (let i = 0; i < 25; i++) expect(read(50).opacity).toBe(0)
    expect(filter.reductions).toBe(1)
    expect(calm(14).opacity).toBe(0)
    expect(calm(23).opacity).toBe(1)
    expect(read(0, 10).opacity).toBe(0)
    expect(filter.reductions).toBe(2)
  })

  it('only learns from quiet continuous time, including when leaves are disabled', () => {
    const { filter, read } = fixture()
    for (let i = 0; i < 60; i++) expect(read(40).opacity).toBe(0)
    expect(filter.learnedBaseline).toBeNull()
    for (let i = 0; i < 100; i++) expect(read(1, 0, false).opacity).toBe(0)
    const learned = filter.learnedBaseline
    expect(learned).toBeLessThan(2.5)
    for (let i = 0; i < 40; i++) read(35)
    expect(filter.learnedBaseline).toBe(learned)
    expect(filter.reductions).toBe(0)
  })

  it('resets on gaps, a rest, a missing face or invalid data', () => {
    const { filter, read, calm } = fixture(0.5)
    for (const dt of [300, 0, -1, 500]) {
      expect(calm(40).opacity).toBe(1)
      expect(read(1, 0, true, dt).opacity).toBe(0)
    }
    expect(calm(40).opacity).toBe(1)
    filter.interrupt()
    expect(read().opacity).toBe(0)
    expect(read(NaN).state).toBe('hidden')
    expect(read(1, Infinity).state).toBe('hidden')
  })
})
