import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appendPractice, clearJournal, readJournal, type JournalEntry } from '../src/family/journal'

const key = 'steady:journal:v1'
const entry: JournalEntry = { seconds: 30, trackedSeconds: 22, reductions: 3, baseline: 1.7, demo: false }
const empty = { days: [], baseline: null }
const values = new Map<string, string>()
const storage = {
  getItem: (name: string) => values.get(name) ?? null,
  setItem: vi.fn((name: string, value: string) => { values.set(name, value) }),
  removeItem: vi.fn((name: string) => { values.delete(name) }),
}
const date = (day: number) => new Date(2026, 0, day, 12)

beforeEach(() => {
  values.clear()
  vi.clearAllMocks()
  vi.stubGlobal('localStorage', storage)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('local practice journal', () => {
  it('saves only daily totals, clamps durations and keeps reads free of extra writes', () => {
    const extra = { ...entry, seconds: 127, trackedSeconds: 130, reductions: 1.8,
      samples: [55], intention: 'water', contact: 'private' }
    expect(appendPractice(extra, date(1))).toBe(true)
    expect(appendPractice({ ...entry, seconds: 1.5, trackedSeconds: -1, reductions: -3 }, date(1))).toBe(true)
    const day = { day: '2026-01-01', sessions: 2, seconds: 121.5, trackedSeconds: 120, reductions: 1 }
    const result = readJournal(date(1))
    expect(result).toEqual({ days: [day], baseline: 1.7 })
    expect(JSON.parse(values.get(key)!)).toEqual({ ...result, baselineDay: day.day })
    expect(storage.setItem).toHaveBeenCalledTimes(2)
  })

  it('skips a demo or invalid duration without touching the journal', () => {
    expect(appendPractice({ ...entry, demo: true }, date(1))).toBe(false)
    for (const seconds of [0, -4, 0.99, NaN, Infinity]) {
      expect(appendPractice({ ...entry, seconds }, date(1))).toBe(false)
    }
    expect(values.size).toBe(0)
    expect(appendPractice({ ...entry, seconds: 1, trackedSeconds: NaN, reductions: Infinity }, date(1))).toBe(true)
    expect(readJournal(date(1))).toEqual({
      days: [{ day: '2026-01-01', sessions: 1, seconds: 1, trackedSeconds: 0, reductions: 0 }],
      baseline: null,
    })
  })

  it('accepts both baseline boundaries and ignores invalid or absent replacements', () => {
    appendPractice({ ...entry, baseline: 0.5 }, date(1))
    for (const baseline of [null, -1, 0.49, 6.01, Infinity, NaN]) {
      appendPractice({ ...entry, baseline }, date(2))
      expect(readJournal(date(2)).baseline).toBe(0.5)
    }
    appendPractice({ ...entry, baseline: 6 }, date(3))
    expect(readJournal(date(9)).baseline).toBe(6)
    expect(readJournal(date(10))).toEqual(empty)
    expect(values.has(key)).toBe(false)
  })

  it('expires the last valid baseline independently of timer-only and demo sessions', () => {
    appendPractice(entry, date(1))
    appendPractice({ ...entry, trackedSeconds: 0 }, date(4))
    appendPractice({ ...entry, baseline: null }, date(6))
    appendPractice({ ...entry, demo: true }, date(7))
    expect(readJournal(date(7)).baseline).toBe(1.7)
    const current = readJournal(date(8))
    expect(current.baseline).toBeNull()
    expect(current.days.map(d => d.day)).toEqual(['2026-01-06', '2026-01-04'])
    expect(JSON.parse(values.get(key)!)).toEqual({ ...current, baselineDay: null })
  })

  it('retains seven local calendar dates over New Year even just after midnight', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')
    for (let d = -3; d <= 4; d++) appendPractice(entry, new Date(2026, 0, d, 0, 5))
    expect(readJournal(new Date(2026, 0, 4, 23, 59)).days.map(d => d.day)).toEqual([
      '2026-01-04', '2026-01-03', '2026-01-02', '2026-01-01',
      '2025-12-31', '2025-12-30', '2025-12-29',
    ])
    expect(JSON.parse(values.get(key)!).days).toHaveLength(7)
  })

  it.each([
    ['spring', 2, 8, 23, '2026-03-08', '2026-03-09'],
    ['fall', 10, 1, 25, '2026-11-01', '2026-11-02'],
  ] as const)('keeps both local dates as clocks change in %s', (_, month, day, hours, first, next) => {
    vi.stubEnv('TZ', 'America/New_York')
    const start = new Date(2026, month, day, 0, 15)
    const tomorrow = new Date(2026, month, day + 1, 0, 15)
    expect((tomorrow.getTime() - start.getTime()) / 3_600_000).toBe(hours)
    appendPractice(entry, start)
    appendPractice({ ...entry, trackedSeconds: 0 }, tomorrow)
    expect(readJournal(tomorrow).days.map(row => row.day)).toEqual([next, first])
    expect(readJournal(new Date(2026, month, day + 6, 23, 55)).baseline).toBe(1.7)
    expect(readJournal(new Date(2026, month, day + 7, 0, 5)).baseline).toBeNull()
  })

  it('drops malformed, duplicate, expired and future data without exposing extra fields', () => {
    const day = { day: '2026-01-04', sessions: 1, seconds: 32, trackedSeconds: 12, reductions: 1 }
    values.set(key, JSON.stringify({
      baseline: 2, baselineDay: '2026-01-08', private: 'secret',
      days: [
        null, 'invalid', { ...day, day: '2026-01-08' }, { ...day, day: '2025-12-31' },
        { ...day, day: '2026-01-07', trackedSeconds: 33 }, { ...day, day: '2026-01-06', seconds: 121 },
        { ...day, day: '2026-01-05', sessions: 0 }, { ...day, day: '2026-01-03', reductions: -1 },
        { ...day, day: '2026-01-02', seconds: '32' }, { ...day, day: '2026-01-01', trackedSeconds: -1 },
        { ...day, frames: [1] }, day,
      ],
    }))
    expect(readJournal(date(7))).toEqual({ days: [day], baseline: null })
    expect(JSON.parse(values.get(key)!)).toEqual({ days: [day], baseline: null, baselineDay: null })
  })

  it('handles invalid JSON, ignores invalid clocks and only clears its own key', () => {
    values.set('steady:family:v1', 'contact')
    values.set('steady:locale', 'ml-IN')
    values.set(key, '{broken')
    expect(readJournal(date(1))).toEqual(empty)
    expect(values.has(key)).toBe(false)
    values.set(key, 'null')
    expect(appendPractice(entry, date(1))).toBe(true)
    expect(readJournal(new Date(NaN))).toEqual(empty)
    expect(appendPractice(entry, new Date(NaN))).toBe(false)
    expect(readJournal(date(1)).days).toHaveLength(1)
    expect(clearJournal()).toBe(true)
    expect([...values.entries()]).toEqual([['steady:family:v1', 'contact'], ['steady:locale', 'ml-IN']])
  })

  it('returns the usable part of a read-only journal and reports failed changes', () => {
    appendPractice(entry, date(1))
    appendPractice(entry, date(2))
    const denied = () => { throw new DOMException('Read only', 'QuotaExceededError') }
    vi.stubGlobal('localStorage', { ...storage, setItem: denied, removeItem: denied })
    expect(readJournal(date(8)).days.map(d => d.day)).toEqual(['2026-01-02'])
    expect(appendPractice(entry, date(8))).toBe(false)
    expect(clearJournal()).toBe(false)
  })

  it('does not write over existing data when storage access is denied', () => {
    vi.stubGlobal('localStorage', { ...storage, getItem: () => { throw new DOMException('Blocked', 'SecurityError') } })
    expect(readJournal(date(4))).toEqual(empty)
    expect(appendPractice(entry, date(4))).toBe(false)
    expect(storage.setItem).not.toHaveBeenCalled()
    vi.stubGlobal('localStorage', undefined)
    expect(readJournal()).toEqual(empty)
    expect(appendPractice(entry)).toBe(false)
    expect(clearJournal()).toBe(false)
  })
})
