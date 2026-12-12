import { useEffect, useState, useSyncExternalStore } from 'react'
import { Play, Square, X } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { Switch } from '../components/Switch'
import { ContactForm } from '../components/ContactForm'
import { VelocityChart } from '../components/VelocityChart'
import type { Contact } from '../family/contact'
import { coveragePercent, type MotionHistory } from '../family/summary'
import { getOfflineStatus, subscribeOffline } from '../offline'
import { sampleTrace } from '../vision/sampleTrace'
import { createPacer, DEMO_THRESHOLD, SLOWER_DISPLAY_MS } from '../session/pacing'
import { slowerVisible, type Session } from '../session/machine'
import { clockText } from '../session/clock'
import type { SessionSummary } from '../types'

interface Props {
  t: Copy
  session: Session
  history: MotionHistory
  close: () => void
  unwell: () => void
  toggleCoaching: () => void
  contact: Contact | null
  save: (value: Contact | null) => boolean
  voiceAvailable: boolean
  voiceFailed: boolean
  listening: boolean
  toggleVoice: () => void
}

function SessionReport({ t, last }: { t: Copy, last?: SessionSummary }) {
  return (
    <section>
      <h3>{t.lastSession}</h3>
      {last ? <dl>
        <div>
          <dt>{last.mode === 'practice' ? t.practiceLength : t.standingLength}</dt>
          <dd>{clockText(last.activeSeconds)}</dd>
        </div>
        {last.mode === 'practice' && <>
          <div><dt>{t.slowerCount}</dt><dd>{last.slowerCueCount}</dd></div>
          <div><dt>{t.coverage}</dt><dd>{coveragePercent(last.activeSeconds, last.trackedSeconds)}%</dd></div>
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

function Telemetry({ t, session, history, toggleCoaching }: Pick<Props, 'session' | 't' | 'history' | 'toggleCoaching'>) {
  const { tracking, phase, paused, coaching } = session
  const [samples, setSamples] = useState(() => history.snapshot())
  const [replay, setReplay] = useState<ReturnType<typeof simulatedRun> | null>(null)
  const [cursor, setCursor] = useState(0)
  useEffect(() => {
    if (tracking !== 'live') return
    const refresh = () => setSamples(history.snapshot())
    refresh()
    const id = window.setInterval(refresh, 250)
    return () => clearInterval(id)
  }, [tracking, history])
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

  const values = replay ? replay.slice(0, cursor) : tracking === 'live' ? samples : []
  const current = values.at(-1)
  const demonstration = replay?.[cursor - 1]
  const early = replay ? demonstration?.earlyRest : session.earlyRest
  const slower = replay ? demonstration?.slower : slowerVisible(session)
  const feedback = early ? t.earlyRest : slower ? t.slower : t.none
  const phaseLabel = replay ? (early ? t.restLabel : t.focusLabel)
    : paused ? t.paused : phase === 'rest' ? t.restLabel : phase === 'focus' ? t.focusLabel
      : phase === 'done' ? t.completed : phase === 'prepare' ? t.ready : t.home
  const fps = current && values.length > 1
    ? Math.round((values.length - 1) * 1000 / (current.timestampMs - values[0].timestampMs)) : 0
  const degrees = (n?: number) => n === undefined ? '—' : n.toFixed(1) + ' °/s'
  return (
    <>
      <section className="readings">
        <div className="tracking-row">
          <h3>{t.camera}</h3>
          <span className={tracking === 'live' ? 'live-indicator' : ''}>{tracking === 'timed' ? t.timedStatus : t[tracking]}</span>
          {!replay && fps > 0 && <span className="ml-auto">{fps} fps</span>}
        </div>
        {session.issue && <p className="panel-note">{t[session.issue]}</p>}
        {replay && <p className="sample-label" role="status">{t.simulated}</p>}
        <h3>{t.speed}</h3>
        <p className="speed-reading">{degrees(current?.filteredSpeedDps)}</p>
        <VelocityChart samples={values} label={t.tenSeconds} thresholdVisible={!!replay || coaching} />
        <dl>
          <div><dt>{t.rawSpeed}</dt><dd>{degrees(current?.yawSpeedDps)}</dd></div>
          <div><dt>{t.totalSpeed}</dt><dd>{degrees(current?.totalSpeedDps)}</dd></div>
          <div><dt>{t.threshold}</dt><dd>{coaching || replay ? DEMO_THRESHOLD + ' °/s' : t.off}</dd></div>
          <div><dt>{t.feedback}</dt><dd>{feedback}</dd></div>
          <div><dt>{t.phase}</dt><dd>{phaseLabel}</dd></div>
        </dl>
      </section>
      <SessionReport t={t} last={session.last} />
      <section>
        <Switch label={t.coaching} checked={coaching} onToggle={toggleCoaching} describedBy="demo-note" />
        <p className="panel-note" id="demo-note">{t.demoNote}</p>
        {phase === 'home' && <button type="button" className="action secondary" onClick={() => {
          setCursor(0)
          setReplay(replay ? null : simulatedRun())
        }}>
          {replay ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
          {replay ? t.replayEnd : t.replay}
        </button>}
      </section>
    </>
  )
}

export function FamilyView(props: Props) {
  const { t, close, session, contact, save, voiceAvailable, voiceFailed, listening, toggleVoice } = props
  return (
    <aside id="family" className="family-panel" aria-labelledby="family-heading" onKeyDown={e => {
      if (e.key === 'Escape') close()
    }}>
      <div className="panel-heading">
        <h2 tabIndex={-1} id="family-heading">{t.family}</h2>
        <button type="button" aria-label={t.close} onClick={close}><X aria-hidden="true" /></button>
      </div>
      <button className="action help-button mobile-help" onClick={props.unwell}>{t.unwell}</button>
      <Telemetry key={session.phase === 'home' ? 'demo' : 'practice'} {...props} />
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
