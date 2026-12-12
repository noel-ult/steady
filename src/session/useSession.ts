import { useCallback, useEffect, useLayoutEffect, useReducer, useState, useSyncExternalStore } from 'react'
import { startCamera } from '../vision/camera'
import { createPacer } from './pacing'
import { initialSession, isRunning, reduceSession, type Intent } from './machine'
import { MotionHistory } from '../family/summary'
import { appendPractice, clearJournal, readJournal } from '../family/journal'
import { useJournal } from '../family/useJournal'
import { BackgroundFilter } from '../vision/adaptation'
import type { SessionSummary } from '../types'

const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
function subscribeMotion(notify: () => void) {
  motionPreference.addEventListener('change', notify)
  return () => motionPreference.removeEventListener('change', notify)
}

function returningToHelp() {
  try { return sessionStorage.getItem('steady:help') === '1' } catch { return false }
}

export function useSession(drawerOpen: boolean) {
  const [session, dispatch] = useReducer(reduceSession, undefined, () => initialSession(returningToHelp()))
  const reducedMotion = useSyncExternalStore(subscribeMotion, () => motionPreference.matches)
  const [history] = useState(() => new MotionHistory())
  const [logFailed, setLogFailed] = useState(false)
  const { journal, refresh } = useJournal()
  const [gate] = useState(() => ({
    pacer: createPacer(), coaching: false, focusing: false, leaves: false, mesh: false,
    demo: false, filter: new BackgroundFilter(), written: undefined as SessionSummary | undefined,
  }))
  const send = useCallback((intent: Intent) => {
    if (intent.type === 'unwell' || intent.type === 'home') {
      // Persist the return destination before an external message composer can take over.
      try {
        if (intent.type === 'unwell') sessionStorage.setItem('steady:help', '1')
        else sessionStorage.removeItem('steady:help')
      } catch { /* Private browsing may disallow storage. The in-memory flow still works. */ }
    }
    dispatch({ ...intent, now: performance.now() })
  }, [])

  const { phase, last, demo } = session
  useLayoutEffect(() => {
    // A demo never creates a new summary. When switching from the camera to
    // the demo, finish the real session before replacing its filter.
    if (last && last !== gate.written) {
      gate.written = last
      if (last.mode === 'practice' && last.activeSeconds >= 1 && !gate.demo) {
        setLogFailed(!appendPractice({
          seconds: last.activeSeconds, trackedSeconds: last.trackedSeconds,
          reductions: gate.filter.reductions, baseline: gate.filter.learnedBaseline, demo: false,
        }))
        refresh()
      }
    }
    if (phase === 'prepare' || gate.demo !== demo) {
      gate.filter = new BackgroundFilter(demo ? null : readJournal().baseline)
      gate.pacer = createPacer()
      gate.demo = demo
    }
  }, [gate, phase, last, demo, refresh])

  useLayoutEffect(() => {
    gate.mesh = drawerOpen
    if (!drawerOpen) history.mesh = null
    gate.focusing = session.phase === 'focus' && !session.paused
    gate.leaves = gate.focusing && session.leaves && !reducedMotion
    if (session.leaves && reducedMotion) send({ type: 'still' })
    if (!gate.focusing) {
      gate.filter.interrupt()
      history.updateBackground(null)
    }
    gate.coaching = gate.focusing && session.coaching && session.tracking === 'live'
    if (session.phase !== 'focus') gate.pacer = createPacer()
    else if (!gate.coaching) gate.pacer(null)
  }, [gate, history, drawerOpen, reducedMotion, send, session.phase, session.paused, session.coaching, session.tracking, session.leaves])

  const capture = session.camera && !session.paused
  useLayoutEffect(() => {
    if (!capture) return
    // Each camera instance owns its pending stream and ignores old async work after disposal.
    const dispose = startCamera({
      demo,
      wantsMesh: () => gate.mesh,
      onMesh(frame) { history.mesh = gate.mesh ? frame : null },
      onStatus(status, issue) {
        if (status !== 'live') {
          gate.filter.interrupt()
          history.clear()
        }
        send({ type: 'tracking', status, issue })
      },
      onSample(sample) {
        history.push(sample)
        if (gate.focusing) history.updateBackground(gate.filter.measure(sample, gate.leaves))
        if (!gate.coaching) return
        const decision = gate.pacer(sample)
        if (decision) send({ type: decision })
      },
    })
    return () => { dispose(); history.clear() }
  }, [capture, demo, gate, history, send])

  useEffect(() => {
    if (!isRunning(session)) return
    // Re-align each tick with the monotonic clock, even after a slow render.
    const now = performance.now() - session.originMs!
    const next = (Math.floor(session.elapsedMs / 1000) + 1) * 1000
    const timer = window.setTimeout(() => send({ type: 'tick' }), Math.max(1, Math.ceil(next - now)))
    return () => clearTimeout(timer)
  }, [session, send])

  useEffect(() => {
    const hide = () => send({ type: 'hidden' })
    const visibility = () => { if (document.hidden) hide() }
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [send])
  function clearLog() {
    if (session.phase !== 'home') return
    if (!clearJournal()) return setLogFailed(true)
    gate.filter = new BackgroundFilter()
    gate.written = undefined
    setLogFailed(false)
    refresh()
    send({ type: 'forget' })
  }
  return { session, send, history, reducedMotion, journal, logFailed, clearLog }
}
