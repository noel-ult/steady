import { useEffect, useState } from 'react'
import type { MotionHistory } from '../family/summary'
import { ArrowLeft, CircleCheck, Eye, Play } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { VisualAnchor } from '../components/VisualAnchor'
import { UnwellButton } from '../components/UnwellButton'
import { SessionControls } from '../components/SessionControls'
import { Switch } from '../components/Switch'
import { Repeat } from '../components/Repeat'
import { clockText, PRACTICE_MS, remainingSeconds } from '../session/clock'
import { slowerVisible, type Session, type Intent } from '../session/machine'

function LiveReading({ history, label }: { history: MotionHistory, label: string }) {
  const [speed, setSpeed] = useState<number | undefined>()
  useEffect(() => {
    const id = setInterval(() => {
      setSpeed(history.snapshot().at(-1)?.filteredSpeedDps)
    }, 250)
    return () => clearInterval(id)
  }, [history])
  return <span className="compact-reading">{label} · {speed === undefined ? '—' : speed.toFixed(1) + ' °/s'}</span>
}

export function Practice({ t, session, send, repeat, history }: {
  history?: MotionHistory
  t: Copy, session: Session, send: (event: Intent) => void, repeat?: () => void
}) {
  const { phase, elapsedMs, tracking, paused, issue } = session
  const help = <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
  if (phase === 'prepare') {
    const pending = tracking === 'loading' || tracking === 'lost'
    const hint = pending ? t.waiting : issue ? t[issue] + ' ' + t.timed
      : tracking === 'live' ? t.camera + ' · ' + t.live : t.privacy
    return (
      <div className="activity prepare">
        <div className="flex items-center justify-between">
          <button className="tool square" aria-label={t.back} onClick={() => send({ type: 'home' })}>
            <ArrowLeft aria-hidden="true" />
          </button>
          {repeat && <Repeat label={t.repeat} onClick={repeat} />}
        </div>
        <h1 tabIndex={-1}>{t.ready}</h1>
        <div className="intro-icon" aria-hidden="true"><Eye strokeWidth={1.55} /></div>
        <p className="instruction">{t.prepare}</p>
        <p className="detail">{t.personal}</p>
        <div className="camera-choice">
          <Switch label={t.guidance} checked={session.camera} onToggle={() => send({ type: 'camera' })} describedBy="camera-help" />
          <p id="camera-help" role="status" className="detail">{hint}</p>
        </div>
        <div className="action-stack">
          <button className="action primary" onClick={() => send({ type: 'start' })}>
            <Play fill="currentColor" aria-hidden="true" /> {pending ? t.timedStart : t.start}
          </button>
          {help}
        </div>
      </div>
    )
  }
  if (phase === 'done') {
    return (
      <div className="activity finish">
        <CircleCheck className="finish-check" aria-hidden="true" />
        <h1 tabIndex={-1}>{t.complete}</h1>
        <p className="instruction">{t.takeTime}</p>
        <div className="action-stack">
          <button className="action primary" onClick={() => send({ type: 'home' })}>{t.done}</button>
          {help}
        </div>
      </div>
    )
  }
  const feedback = slowerVisible(session) ? t.slower
    : tracking === 'lost' ? t.faceLost : tracking === 'timed' && issue ? t.timed : ''
  return (
    <div className="activity practice-view">
      <p className="clock" role="timer">{clockText(remainingSeconds(PRACTICE_MS, elapsedMs))}</p>
      <h1 tabIndex={-1} aria-live="polite">{paused ? t.paused : phase === 'focus' ? t.focus : t.rest}</h1>
      <div className="anchor-slot">
        {!paused && phase === 'focus' && <VisualAnchor />}
      </div>
      <div className="cue-slot">
        <span role="status">{feedback}</span>
        {history && !feedback && (tracking === 'live'
          ? <LiveReading history={history} label={t.live} />
          : <span className="compact-reading">{t.timedStatus}</span>)}
      </div>
      <SessionControls t={t} send={send} paused={paused} />
    </div>
  )
}
