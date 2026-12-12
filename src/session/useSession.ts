import { useCallback, useEffect, useLayoutEffect, useReducer, useState } from 'react'
import { startCamera } from '../vision/camera'
import { createPacer } from './pacing'
import { initialSession, isRunning, reduceSession, type Intent } from './machine'
import { MotionHistory } from '../family/summary'

function returningToHelp() {
  try { return sessionStorage.getItem('steady:help') === '1' } catch { return false }
}

export function useSession() {
  const [session, dispatch] = useReducer(reduceSession, undefined, () => initialSession(returningToHelp()))
  const [history] = useState(() => new MotionHistory())
  const [gate] = useState(() => ({ pacer: createPacer(), active: false }))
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

  useLayoutEffect(() => {
    gate.active = session.phase === 'focus' && !session.paused && session.coaching && session.tracking === 'live'
    if (session.phase !== 'focus') gate.pacer = createPacer()
    else if (!gate.active) gate.pacer(null)
  }, [gate, session.phase, session.paused, session.coaching, session.tracking])

  const capture = session.camera && !session.paused
  useLayoutEffect(() => {
    if (!capture) return
    // Each camera instance owns its pending stream and ignores old async work after disposal.
    const dispose = startCamera({
      onStatus(status, issue) {
        if (status !== 'live') history.clear()
        send({ type: 'tracking', status, issue })
      },
      onSample(sample) {
        history.push(sample)
        if (!gate.active) return
        const decision = gate.pacer(sample)
        if (decision) send({ type: decision })
      },
    })
    return () => { dispose(); history.clear() }
  }, [capture, gate, history, send])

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
  return { session, send, history }
}
