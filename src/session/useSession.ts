import { useCallback, useEffect, useLayoutEffect, useReducer, useState, useSyncExternalStore } from 'react'
import { startCamera } from '../vision/camera'
import { createPacer } from './pacing'
import { initialSession, isRunning, modeFor, reduceSession, type Intent } from './machine'
import { FOLLOW_UP_MS, FOLLOW_UP_PRIVACY_MS } from './clock'
import { MovementObserver, type MovementAxis } from '../vision/movement'
import { LESSON_STEP_MS } from './lesson'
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
    observer: undefined as MovementObserver | undefined, key: '', observing: false,
    standing: false, moving: false, cycles: 0,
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
  const standing = modeFor(phase) === 'standing'
  useLayoutEffect(() => {
    if (reducedMotion && phase === 'welcome' && session.camera) send({ type: 'cameraOff' })
  }, [phase, session.camera, reducedMotion, send])
  useLayoutEffect(() => {
    const axis: MovementAxis | 'standing' | undefined = standing ? 'standing' : session.axis
    const key = demo ? 'demo' : axis ?? ''
    if (key !== gate.key) {
      gate.observer = axis && new MovementObserver(axis)
      gate.key = key
      gate.cycles = 0
      gate.moving = false
    }
    gate.standing = standing
    gate.observing = (standing || phase === 'focus') && !session.paused && session.tracking === 'live'
    if (!gate.observing) {
      gate.observer?.interrupt()
      gate.moving = false
    }
  }, [gate, demo, standing, phase, session.axis, session.paused, session.tracking])

  useEffect(() => {
    if (phase !== 'rise') return
    const timer = window.setTimeout(() => send({ type: 'followUp' }), FOLLOW_UP_MS)
    return () => clearTimeout(timer)
  }, [phase, send])

  useEffect(() => {
    if (phase !== 'example' || session.paused || session.lesson === 'watchEnd') return
    const timer = window.setTimeout(() => send({ type: 'nextExample' }), LESSON_STEP_MS)
    return () => clearTimeout(timer)
  }, [phase, session.lesson, session.lessonStart, session.paused, send])

  useEffect(() => {
    if (!session.camera || (phase !== 'afterRise' && phase !== 'check' && phase !== 'seated'
      && phase !== 'welcome' && phase !== 'prepare')) return
    const timer = window.setTimeout(() => send({ type: 'cameraOff' }),
      phase === 'afterRise' ? FOLLOW_UP_PRIVACY_MS : 60_000)
    return () => clearTimeout(timer)
  }, [phase, session.camera, send])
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
    gate.mesh = !session.paused && (drawerOpen || (!reducedMotion &&
      (phase === 'welcome' || phase === 'prepare' || phase === 'focus')))
    if (!gate.mesh) history.clearMirror()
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

  const capture = session.camera && !session.paused && phase !== 'clarity'
  useLayoutEffect(() => {
    if (!capture) return
    // Each camera instance owns its pending stream and ignores old async work after disposal.
    const dispose = startCamera({
      demo,
      wantsMesh: () => gate.mesh,
      onMesh(frame) {
        if (frame && gate.mesh) history.mesh = frame
        else history.clearMirror()
      },
      onStatus(status, issue) {
        if (status !== 'live') {
          gate.observer?.interrupt()
          gate.moving = false
          gate.filter.interrupt()
          history.clear()
        }
        send({ type: 'tracking', status, issue })
      },
      onSample(sample) {
        if (gate.observer && gate.observing) {
          const { cycles, moving } = gate.observer.measure(sample)
          if (cycles !== gate.cycles || moving !== gate.moving) {
            gate.cycles = cycles
            gate.moving = moving
            send({ type: 'movement', cycles, moving })
          }
        }
        // The standing view gets a short factual status, never a trace or score.
        if (gate.standing) return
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
