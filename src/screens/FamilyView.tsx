import { useEffect, useState, useSyncExternalStore } from 'react'
import { FileChartColumn, Play, Square, VideoOff, X } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { Switch } from '../components/Switch'
import { ContactForm } from '../components/ContactForm'
import { SwayChart, VelocityChart } from '../components/VelocityChart'
import { FaceMesh } from '../components/FaceMesh'
import { CoachHead } from '../components/CoachHead'
import { mirrorPose } from '../session/lesson'
import { PracticeLog } from '../components/PracticeLog'
import type { Contact } from '../family/contact'
import type { Journal } from '../family/journal'
import type { MotionHistory } from '../family/summary'
import { getOfflineStatus, subscribeOffline } from '../offline'
import { sampleTrace } from '../vision/sampleTrace'
import { createPacer, DEMO_THRESHOLD, SLOWER_DISPLAY_MS } from '../session/pacing'
import { cameraStandby, slowerVisible, type Session } from '../session/machine'
import { clockText } from '../session/clock'
import type { SessionSummary } from '../types'
import type { routineCounts } from '../session/movementReport'

interface Props {
  t: Copy
  session: Session
  history: MotionHistory
  close: () => void
  unwell: () => void
  toggleCoaching: () => void
  toggleDemo: () => void
  reducedMotion: boolean
  logFailed: boolean
  journal: Journal
  clearLog: () => void
  measuredMs?: number
  totals?: ReturnType<typeof routineCounts>
  openReport: () => void
  openExample: () => void
  contact: Contact | null
  save: (value: Contact | null) => boolean
  voiceAvailable: boolean
  voiceFailed: boolean
  listening: boolean
  toggleVoice: () => void
}

function SessionReport({ t, last, measuredMs, totals }: Pick<Props, 't' | 'measuredMs' | 'totals'> & { last?: SessionSummary }) {
  return (
    <section>
      <h3>{t.lastSession}</h3>
      {last ? <dl>
        <div>
          <dt>{last.mode === 'practice' ? t.practiceLength : t.standingLength}</dt>
          <dd>{clockText(last.activeSeconds)}</dd>
        </div>
        {last.mode === 'practice' && <>
          {last.cycles !== undefined && <div><dt>{last.shifts ? t.shiftsSeen : t.turnsSeen}</dt>
            <dd>{measuredMs ? last.cycles : '—'}</dd></div>}
          {totals?.returns !== undefined && <div><dt>{t.turnsSeen}</dt><dd>{totals.returns}</dd></div>}
          {totals?.shifts !== undefined && <div><dt>{t.shiftsSeen}</dt><dd>{totals.shifts}</dd></div>}
          <div><dt>{t.slowerCount}</dt><dd>{last.slowerCueCount}</dd></div>
          <div><dt>{t.coverage}</dt><dd>{clockText(last.trackedSeconds)}</dd></div>
        </>}
        <div><dt>{t.phase}</dt><dd>{last.outcome === 'unwell' ? t.interrupted : t[last.outcome]}</dd></div>
      </dl> : <p className="panel-note">{t.emptySummary}</p>}
    </section>
  )
}

function OfflineReport({ t }: { t: Copy }) {
  const { core, camera } = useSyncExternalStore(subscribeOffline, getOfflineStatus)
  return (
    <section>
      <h3>{t.offline}</h3>
      <p className="panel-note">{core === 'loading' ? t.coreLoading : core === 'ready' ? t.coreReady : t.coreFail}</p>
      {core === 'ready' && <p className="panel-note">
        {camera === 'loading' ? t.visionLoading : camera === 'ready' ? t.visionReady : t.visionFail}
      </p>}
    </section>
  )
}

function simulatedRun() {
  const step = createPacer()
  let cueUntil = 0
  let earlyRest = false
  return sampleTrace().map(sample => {
    const decision = step(sample)
    if (decision === 'slower') cueUntil = sample.timestampMs + SLOWER_DISPLAY_MS
    if (decision === 'earlyRest') earlyRest = true
    return { ...sample, slower: sample.timestampMs < cueUntil, earlyRest }
  })
}

function Telemetry({ t, session, history, reducedMotion }: Props) {
  const { tracking, phase, paused, coaching, demo } = session
  const [readings, setReadings] = useState(() => ({
    samples: history.snapshot(), mesh: history.mesh, background: history.getBackground(),
  }))
  const [replay, setReplay] = useState<ReturnType<typeof simulatedRun> | null>(null)
  const [cursor, setCursor] = useState(0)
  useEffect(() => {
    const refresh = () => setReadings({
      samples: history.snapshot(), mesh: history.mesh, background: history.getBackground(),
    })
    refresh()
    if (tracking !== 'live') return
    const id = window.setInterval(refresh, 100)
    return () => clearInterval(id)
  }, [tracking, history, demo])
  useEffect(() => {
    if (!replay) return
    const start = performance.now()
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start
      setCursor(Math.min(replay.length, Math.floor(elapsed / 100)))
      if (elapsed >= 10_000) clearInterval(timer)
    }, 200)
    return () => clearInterval(timer)
  }, [replay])

  const live = tracking === 'live' && !paused && !replay
  // Keep the renderer warm while waiting for a fresh reading. Recreating a
  // GPU context on every missed frame can cause more gaps on slower devices.
  const showHead = !reducedMotion && (phase === 'focus' || demo) && session.camera && !paused && !replay
  const mesh = live ? readings.mesh : null
  const values = replay ? replay.slice(0, cursor) : live ? readings.samples : []
  const background = live && phase === 'focus' ? readings.background : null
  const opacity = session.leaves && !reducedMotion ? Math.round((background?.opacity ?? 0) * 100) : 0
  const current = values.at(-1)
  const demonstration = replay?.[cursor - 1]
  const early = replay ? demonstration?.earlyRest : session.earlyRest
  const slower = replay ? demonstration?.slower : slowerVisible(session)
  const feedback = early ? t.earlyRest : slower ? t.slower : t.none
  const resting = phase === 'rest' || session.turn?.cue === 'restHead' || session.shift?.cue === 'restHead'
  const phaseLabel = replay ? (early ? t.restLabel : t.focusLabel)
    : paused ? t.paused : resting ? t.restLabel : phase === 'focus' ? t.focusLabel : phase === 'clarity' ? (session.twoTargets ? t.bothClear : t.clarityTitle)
      : phase === 'done' ? (!demo && session.last?.outcome === 'stopped' ? t.stopped : t.completed)
        : phase === 'prepare' ? (session.twoTargets ? t.shiftReady : t.ready) : phase === 'home' ? t.home : t.practiceTime
  const fps = current && values.length > 1
    ? Math.round((values.length - 1) * 1000 / (current.timestampMs - values[0].timestampMs)) : 0
  const degrees = (n?: number) => n === undefined ? '—' : n.toFixed(1) + '°'
  const speed = (n?: number) => n === undefined ? '—' : n.toFixed(1) + ' °/s'
  return (
    <>
      <section className="readings">
        <div className="tracking-row">
          {demo ? <span className={live ? 'live-indicator' : ''}>{t.demoVideo}</span> : <h3>{t.camera}</h3>}
          {(!demo || !live) && <span className={live ? 'live-indicator' : ''}>
            {tracking === 'timed' ? t.timedStatus : cameraStandby(session) ? t.paused : t[tracking]}
          </span>}
          {!replay && fps > 0 && <span className="ml-auto">{fps} fps</span>}
          {phase === 'home' && <button type="button" className="action secondary sample-button" onClick={() => {
            setCursor(0)
            setReplay(replay ? null : simulatedRun())
          }}>
            {replay ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
            {replay ? t.replayEnd : t.replay}
          </button>}
        </div>
        {session.issue && (!demo || tracking === 'timed') &&
          <p className="panel-note">{demo ? t.demoError : t[session.issue]}</p>}
        {replay && <p className="sample-label" role="status">{t.simulated}</p>}
        {(mesh || showHead) && <div className="face-pair" hidden={!mesh}>
          {mesh && <FaceMesh frame={mesh} label={t.mesh} />}
          {showHead && <div className="model-box" role="img" aria-label={demo ? t.guideModel : t.liveModel}>
            <CoachHead compact pose={() => mirrorPose(history.latest(), performance.now())} />
          </div>}
        </div>}
        {current && <dl className="angles">
          <div><dt>{t.yaw}</dt><dd>{degrees(current.smoothedYawDeg)}</dd></div>
          <div><dt>{t.pitch}</dt><dd>{degrees(current.smoothedPitchDeg)}</dd></div>
        </dl>}
        <h3>{t.speed}</h3>
        <p className="speed-reading">{speed(current?.filteredSpeedDps)}</p>
        <VelocityChart samples={values} label={t.tenSeconds} thresholdVisible={!!replay || coaching} />
        {!replay && <div className="visibility-meter">
          <h3><span>{t.visibility}</span> <span>{opacity}%</span></h3>
          <div role="meter" aria-label={t.visibility} aria-valuenow={opacity} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: opacity + '%' }} />
          </div>
          <p className="panel-note">{reducedMotion ? t.motionBlocked
            : session.leaves && background ? t[background.state] : t.hidden}</p>
        </div>}
        <dl>
          <div><dt>{t.sway}</dt><dd>{degrees(current?.swayDeg)}</dd></div>
        </dl>
        <SwayChart samples={values} />
        <dl>
          {!replay && <>
            <div><dt>{t.baseline}</dt><dd>{speed(background?.baseline)}</dd></div>
            <div><dt>{t.cutoff}</dt><dd>{speed(background?.high)}</dd></div>
          </>}
          <div><dt>{t.rawSpeed}</dt><dd>{speed(current?.yawSpeedDps)}</dd></div>
          <div><dt>{t.totalSpeed}</dt><dd>{speed(current?.totalSpeedDps)}</dd></div>
          <div><dt>{t.threshold}</dt><dd>{coaching || replay ? DEMO_THRESHOLD + ' °/s' : t.off}</dd></div>
          <div><dt>{t.feedback}</dt><dd>{feedback}</dd></div>
          <div><dt>{t.phase}</dt><dd>{phaseLabel}</dd></div>
        </dl>
      </section>
    </>
  )
}

export function FamilyView(props: Props) {
  const { t, close, session, contact, save, voiceAvailable, voiceFailed, listening, toggleVoice } = props
  return (
    <aside id="family" className="family-panel" aria-labelledby="family-heading">
      <div className="panel-heading">
        <h2 tabIndex={-1} id="family-heading">{t.family}</h2>
        <button type="button" aria-label={t.close} onClick={close}><X aria-hidden="true" /></button>
      </div>
      <button className="action help-button mobile-help" onClick={props.unwell}>{t.unwell}</button>
      {session.phase === 'home' && <>
        <button type="button" className="action secondary open-report" onClick={props.openReport}>
          <FileChartColumn aria-hidden="true" />{props.measuredMs !== undefined ? t.viewReport : t.sampleReport}
        </button>
        <button type="button" className="action primary open-example" onClick={props.openExample}>
          <Play fill="currentColor" aria-hidden="true" />
          <span>{t.trackExample}<small><VideoOff aria-hidden="true" />{t.exampleLabel}</small></span>
        </button>
      </>}
      <section className="demo-switch">
        <Switch label={t.demoVideo} checked={session.demo} onToggle={props.toggleDemo} describedBy={session.demo ? undefined : 'demo-help'} />
        {!session.demo && <p className="panel-note" id="demo-help">{t.demoHelp}</p>}
      </section>
      <Telemetry key={session.phase === 'home' ? 'demo' : 'practice'} {...props} />
      <PracticeLog t={t} home={session.phase === 'home'} hasReport={props.measuredMs !== undefined} log={props.journal} logFailed={props.logFailed} clearLog={props.clearLog} />
      <SessionReport t={t} last={session.last} measuredMs={props.measuredMs} totals={props.totals} />
      <section>
        <Switch label={t.coaching} checked={session.coaching} onToggle={props.toggleCoaching} describedBy="demo-note" />
        <p className="panel-note" id="demo-note">{t.demoNote}</p>
      </section>
      <ContactForm t={t} contact={contact} save={save} />
      <section>
        {voiceAvailable ? <>
          <Switch label={t.localCommands} checked={listening} onToggle={toggleVoice} describedBy="voice-detail" />
          <p className="panel-note" id="voice-detail">{voiceFailed ? t.noCommands : t.voiceHelp}</p>
        </> : <><h3>{t.localCommands}</h3><p className="panel-note">{t.noCommands}</p></>}
      </section>
      <OfflineReport t={t} />
    </aside>
  )
}
