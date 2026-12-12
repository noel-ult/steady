export type DayRecord = {
  day: string
  sessions: number
  seconds: number
  trackedSeconds: number
  reductions: number
}

export type Journal = { days: DayRecord[], baseline: number | null }
export type JournalEntry = {
  seconds: number
  trackedSeconds: number
  reductions: number
  baseline: number | null
  demo: boolean
}

const KEY = 'steady:journal:v1'
const MAX_SECONDS = 120
type StoredJournal = Journal & { baselineDay: string | null }

// Count local dates, including today. A day may be 23 or 25 hours long.
function week(now: Date) {
  const date = new Date(now)
  if (!Number.isFinite(date.getTime())) throw new RangeError('Invalid date')
  date.setHours(12, 0, 0, 0)
  return Array.from({ length: 7 }, () => {
    const year = String(date.getFullYear()).padStart(4, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    date.setDate(date.getDate() - 1)
    return [year, month, day].join('-')
  })
}

function validBaseline(value: unknown): value is number {
  return typeof value === 'number' && value >= 0.5 && value <= 6
}

function validTotals({ sessions, seconds, trackedSeconds, reductions }: DayRecord) {
  return Number.isSafeInteger(sessions) && sessions > 0 &&
    Number.isFinite(seconds) && seconds >= sessions && seconds <= sessions * MAX_SECONDS &&
    Number.isFinite(trackedSeconds) && trackedSeconds >= 0 && trackedSeconds <= seconds &&
    Number.isSafeInteger(reductions) && reductions >= 0
}

function restore(raw: string | null, dates: string[]): StoredJournal {
  const state: StoredJournal = { days: [], baseline: null, baselineDay: null }
  if (!raw) return state
  let saved: Partial<StoredJournal> | null
  try { saved = JSON.parse(raw) } catch { return state }
  if (!Array.isArray(saved?.days)) return state

  // Project only the allowed totals, once per date, newest first.
  for (const day of dates) {
    const row = saved.days.find(item => item?.day === day && validTotals(item))
    if (!row) continue
    const { sessions, seconds, trackedSeconds, reductions } = row
    state.days.push({ day, sessions, seconds, trackedSeconds, reductions })
    if (day === saved.baselineDay && trackedSeconds > 0 && validBaseline(saved.baseline)) {
      state.baseline = saved.baseline
      state.baselineDay = day
    }
  }
  return state
}

export function readJournal(now = new Date()): Journal {
  try {
    const raw = localStorage.getItem(KEY)
    const state = restore(raw, week(now))
    if (raw !== null) {
      // A read-only store may still have usable recent entries.
      try {
        if (!state.days.length) localStorage.removeItem(KEY)
        else {
          const clean = JSON.stringify(state)
          if (raw !== clean) localStorage.setItem(KEY, clean)
        }
      } catch { /* Keep the filtered result in memory. */ }
    }
    return { days: state.days, baseline: state.baseline }
  } catch { return { days: [], baseline: null } }
}

// Call once on exit from a started practice. No demo, raw samples or intention is saved.
export function appendPractice(entry: JournalEntry, now = new Date()): boolean {
  if (!entry || entry.demo !== false || !Number.isFinite(entry.seconds) || entry.seconds < 1) return false
  try {
    const dates = week(now)
    const state = restore(localStorage.getItem(KEY), dates)
    const day = dates[0]
    if (state.days[0]?.day !== day) {
      state.days.unshift({ day, sessions: 0, seconds: 0, trackedSeconds: 0, reductions: 0 })
    }
    const today = state.days[0]
    const seconds = Math.min(MAX_SECONDS, entry.seconds)
    const tracked = Number.isFinite(entry.trackedSeconds) ? Math.max(0, Math.min(seconds, entry.trackedSeconds)) : 0
    const reductions = Number.isFinite(entry.reductions) ? Math.trunc(entry.reductions) : 0
    today.sessions++
    today.seconds += seconds
    today.trackedSeconds += tracked
    if (Number.isSafeInteger(reductions) && reductions > 0) today.reductions += reductions
    if (!validTotals(today)) return false
    if (tracked > 0 && validBaseline(entry.baseline)) {
      state.baseline = entry.baseline
      state.baselineDay = day
    }
    localStorage.setItem(KEY, JSON.stringify(state))
    return true
  } catch { return false }
}

export function clearJournal(): boolean {
  try {
    localStorage.removeItem(KEY)
    return true
  } catch { return false }
}
