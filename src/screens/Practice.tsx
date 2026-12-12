import { useSyncExternalStore } from 'react'
import type { MotionHistory } from '../family/summary'
import { ArrowLeft, CircleCheck, Eye, EyeOff, Leaf, Play } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { VisualAnchor } from '../components/VisualAnchor'
import { UnwellButton } from '../components/UnwellButton'
import { SessionControls } from '../components/SessionControls'
import { Switch } from '../components/Switch'
import { Repeat } from '../components/Repeat'
import { clockText, PRACTICE_MS, remainingSeconds } from '../session/clock'
import { slowerVisible, type Session, type Intent } from '../session/machine'

// Only this decorative layer subscribes to the frame loop. The letter and
// controls keep their positions as the background changes.
function PeripheralLeaves({ history }: { history: MotionHistory }) {
  const reading = useSyncExternalStore(history.subscribe, history.getBackground)
  const opacity = reading?.opacity ?? 0
  return (
    <div className="leaves" aria-hidden="true" style={{ opacity }} data-moving={opacity > 0}>
      <i /><i /><i /><i />
    </div>
  )
}

export function Practice({ t, session, send, repeat, history, reducedMotion }: {
  history: MotionHistory, reducedMotion: boolean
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
        {session.demo && <p className="demo-label">{t.demoVideo}</p>}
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
  const canShowLeaves = !paused && phase === 'focus' && tracking === 'live' && !reducedMotion
  const slower = slowerVisible(session)
  const feedback = tracking === 'lost' ? (session.demo ? t.lost : t.faceLost)
    : tracking === 'timed' && issue ? t.timed : ''
  const LeafIcon = session.leaves ? EyeOff : Leaf
  return (
    <div className="activity practice-view">
      <div className="practice-caption">
        {session.demo && <span className="demo-label">{t.demoVideo}</span>}
        <p className="clock" role="timer">{clockText(remainingSeconds(PRACTICE_MS, elapsedMs))}</p>
      </div>
      <h1 tabIndex={-1} aria-live="polite">
        {slower ? <span role="status" className="text-berry">{t.slower}</span>
          : paused ? t.paused : phase === 'focus' ? t.focus : t.rest}
      </h1>
      <div className="anchor-slot">
        {canShowLeaves && session.leaves && <PeripheralLeaves history={history} />}
        {!paused && phase === 'focus' && <VisualAnchor />}
      </div>
      <div className="cue-slot">
        {canShowLeaves && <button type="button" className="action leaf-control"
          onClick={() => send({ type: 'leaves' })}>
          <LeafIcon aria-hidden="true" /> {session.leaves ? t.hideLeaves : t.showLeaves}
        </button>}
        {!slower && !canShowLeaves && <span role="status">{feedback}</span>}
      </div>
      <SessionControls t={t} send={send} paused={paused} />
    </div>
  )
}
