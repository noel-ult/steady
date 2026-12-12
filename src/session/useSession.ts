import { useCallback, useEffect, useLayoutEffect, useReducer, useState, useSyncExternalStore } from 'react'
import { startCamera, type CameraControl } from '../vision/camera'
import { createPacer } from './pacing'
import { cameraStandby, initialSession, isRunning, modeFor, reduceSession, type Intent } from './machine'
import { FOLLOW_UP_MS, FOLLOW_UP_PRIVACY_MS } from './clock'
import { StandingObserver } from '../vision/movement'
import { TurnDetector, type TurnReading } from '../vision/turnDetector'
import { ShiftDetector, type ShiftStage } from '../vision/shiftDetector'
import { MovementRecorder, type MovementReport } from './movementReport'
import type { ShiftCue } from './shiftGuide'
import { nextSessionTick } from './turnGuide'
import { LESSON_STEP_MS } from './lesson'
import { SEATED_STEP_MS } from './seated'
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
  const [report, setReport] = useState<MovementReport>()
  const [roundMeasured, setRoundMeasured] = useState(false)
  const { journal, refresh } = useJournal()
  const [gate] = useState(() => ({
    control: undefined as CameraControl | undefined,
    pacer: createPacer(), coaching: false, focusing: false, leaves: false, mesh: false,
    demo: false, filter: new BackgroundFilter(), written: undefined as SessionSummary | undefined,
    stand: new StandingObserver(), turns: undefined as TurnDetector | undefined, baseCycles: 0, basePairs: 0,
    recorder: undefined as MovementRecorder | undefined,
    shifts: undefined as ShiftDetector | undefined, shiftCue: undefined as ShiftCue | undefined,
    shiftStage: undefined as ShiftStage | undefined, cueStart: 0,
    stage: undefined as TurnReading['stage'] | undefined, observing: false,
    standing: false, moving: false, resting: false,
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
    // Only a new, real practice gets a recorder. Finalize against the same
    // accepted summary that the journal receives, even for Stop or Help.
    if (last !== gate.written) {
      setReport(last?.mode === 'practice' ? gate.recorder?.finish(last) : undefined)
      gate.recorder = undefined
    }
    if (!demo && phase === 'focus' && session.axis && !gate.recorder) {
      gate.recorder = new MovementRecorder(session.axis, !!session.twoTargets)
    }
    gate.recorder?.sync(session)
    if (phase === 'clarity') setRoundMeasured(gate.recorder?.roundMeasured ?? false)
    gate.standing = standing
    gate.resting = session.turn?.cue === 'restHead'
    gate.observing = (standing || phase === 'focus') && !session.paused && session.tracking === 'live'
    const cue = session.shift?.cue
    if (gate.observing && cue && cue !== 'restHead' && session.shift && session.originMs !== null) {
      // The two phases of one target share a quiet starting pose. The
      // second picture must establish its own starting pose from scratch.
      if (!gate.shifts || (cue !== gate.shiftCue && cue.endsWith('Eyes'))) {
        gate.shifts = new ShiftDetector(session.axis)
        gate.shiftStage = 'settling'
      }
      gate.shiftCue = cue
      gate.cueStart = session.originMs + session.shift.since
    } else {
      gate.shifts = gate.shiftCue = undefined
    }
    if (!gate.observing) {
      gate.stand.interrupt()
      if (phase !== 'focus' || session.paused || session.tracking !== 'lost') gate.turns = undefined
      gate.stage = undefined
      gate.moving = false
    } else if (!gate.turns && session.axis && !demo && !session.twoTargets) {
      // Only totals accepted by the reducer survive a break. In particular,
      // a late frame during rest can't be credited to the next round.
      gate.turns = new TurnDetector(session.axis)
      gate.baseCycles = session.cycles
      gate.basePairs = session.pairs
    }
  }, [gate, demo, standing, phase, last, session])

  useEffect(() => {
    if (phase !== 'rise') return
    const timer = window.setTimeout(() => send({ type: 'followUp' }), FOLLOW_UP_MS)
    return () => clearTimeout(timer)
  }, [phase, send])

  useEffect(() => {
    if (phase !== 'example' || session.paused || session.lesson === 'watchEnd') return
    const timer = window.setTimeout(() => send({ type: 'nextExample' }), LESSON_STEP_MS)
    return () => clearTimeout(timer)
  }, [phase, session.lesson, session.lessonStart, session.tourIndex, session.paused, send])

  const checking = phase === 'clarity' || phase === 'nextSkill'
  const privacyWindow = checking ? 'checkIn' : phase
  useEffect(() => {
    if (!session.camera || (privacyWindow !== 'afterRise' && privacyWindow !== 'check' && privacyWindow !== 'seated'
      && privacyWindow !== 'welcome' && privacyWindow !== 'prepare' && privacyWindow !== 'checkIn')) return
    const timer = window.setTimeout(() => send({ type: 'cameraOff' }),
      privacyWindow === 'afterRise' ? FOLLOW_UP_PRIVACY_MS : 60_000)
    return () => clearTimeout(timer)
  }, [privacyWindow, session.camera, send])
  useLayoutEffect(() => {
    // A demo never creates a new summary. When switching from the camera to
    // the demo, finish the real session before replacing its filter.
    if (last !== gate.written) {
      gate.written = last
      if (last?.mode === 'practice' && last.activeSeconds >= 1 && !gate.demo) {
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
    gate.focusing = session.phase === 'focus' && !session.paused &&
      session.turn?.cue !== 'restHead' && session.shift?.cue !== 'restHead'
    gate.leaves = gate.focusing && session.leaves && !reducedMotion
    if (session.leaves && reducedMotion) send({ type: 'still' })
    if (!gate.focusing) {
      gate.filter.interrupt()
      history.updateBackground(null)
    }
    gate.coaching = gate.focusing && session.coaching && session.tracking === 'live'
    if (!gate.focusing) gate.pacer = createPacer()
    else if (!gate.coaching) gate.pacer(null)
  }, [gate, history, drawerOpen, reducedMotion, send, session.phase, session.paused, session.coaching, session.tracking,
    session.leaves, session.turn?.cue, session.shift?.cue])

  const capture = session.camera && !session.paused
  const standby = cameraStandby(session)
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
          gate.stand.interrupt()
          gate.recorder?.interrupt()
          gate.shifts?.interrupt()
          gate.turns?.interrupt(true)
          gate.stage = undefined
          gate.moving = false
          gate.filter.interrupt()
          history.clear()
        }
        send({ type: 'tracking', status, issue })
      },
      onSample(sample) {
        gate.recorder?.observe(sample)
        if (gate.observing && gate.standing) {
          const { moving } = gate.stand.measure(sample)
          if (moving !== gate.moving) {
            gate.moving = moving
            send({ type: 'movement', cycles: 0, moving })
          }
        } else if (gate.observing && gate.shifts && gate.shiftCue) {
          const cue = gate.shiftCue
          const stage = gate.shifts.measure(sample, cue.endsWith('Eyes') ? 'eyes' : 'head', gate.cueStart)
          if (stage !== gate.shiftStage) {
            gate.shiftStage = stage
            send({ type: 'shiftStage', stage, cue, displacementDeg: gate.shifts.displacementDeg })
          }
        } else if (gate.observing && gate.turns) {
          const reading = gate.turns.measure(sample)
          if (gate.resting && reading.stage === 'away') {
            // Look only for the original starting position during a rest.
            gate.turns.interrupt(true)
            reading.stage = 'settling'
          }
          // Counts only change on a confirmed return. Keep per-frame data
          // in the local preview, outside React's main screen and narration.
          if (gate.stage !== reading.stage) {
            gate.stage = reading.stage
            send({ type: 'movement', stage: reading.stage, moving: reading.stage === 'away',
              cycles: gate.baseCycles + reading.cycles, pairs: gate.basePairs + reading.pairs })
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
    gate.control = dispose
    return () => { gate.control = undefined; dispose(); history.clear() }
  }, [capture, demo, gate, history, send])

  useLayoutEffect(() => {
    gate.control?.setStandby(standby)
    if (standby) history.clear()
  }, [gate, history, standby])

  useEffect(() => {
    const step = session.seatedStep
    if (phase !== 'seatedMove' || !step || step.since === null) return
    const next = Math.min(SEATED_STEP_MS, (Math.floor(step.elapsed / 1000) + 1) * 1000)
    const timer = window.setTimeout(() => send({ type: 'tick' }), Math.max(1, Math.ceil(step.since + next - performance.now())))
    return () => clearTimeout(timer)
  }, [phase, session.seatedStep, send])

  useEffect(() => {
    if (!isRunning(session)) return
    // Re-align each tick with the monotonic clock, even after a slow render.
    const now = performance.now() - session.originMs!
    const next = nextSessionTick(session.elapsedMs, session.turn, session.shift)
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
    const cleared = clearJournal()
    if (cleared) gate.filter = new BackgroundFilter()
    setLogFailed(!cleared)
    refresh()
    send({ type: 'forget' })
  }
  return { session, send, history, reducedMotion, journal, logFailed, clearLog, report, roundMeasured }
}
