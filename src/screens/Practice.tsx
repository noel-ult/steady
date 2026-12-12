import { useSyncExternalStore } from 'react'
import type { MotionHistory } from '../family/summary'
import { ArrowLeft, ArrowLeftRight, ArrowUpDown, Check, CircleCheck, EyeOff, Leaf, Pause, Play } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { VisualAnchor } from '../components/VisualAnchor'
import { UnwellButton } from '../components/UnwellButton'
import { SessionControls } from '../components/SessionControls'
import { Switch } from '../components/Switch'
import { Repeat } from '../components/Repeat'
import { BLOCK_MS, clockText, PRACTICE_MS, remainingSeconds } from '../session/clock'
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
  const vertical = session.axis === 'vertical'
  const Direction = vertical ? ArrowUpDown : ArrowLeftRight
  const movementLabel = vertical ? t.nod : t.turn
  const round = Math.min(PRACTICE_MS / BLOCK_MS, Math.floor(elapsedMs / BLOCK_MS) + 1)
  const measured = session.trackedMs > 0 || tracking === 'live'
  const count = (n: number) => (
    <span className="motion-count">{t.turnsSeen} <strong>{n}</strong></span>
  )
  const help = <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
  if (phase === 'prepare') {
    const pending = tracking === 'loading' || tracking === 'lost'
    const hint = pending ? t.waiting : issue ? t[issue] + ' ' + t.timed
      : tracking === 'live' ? t.camera + ' · ' + t.live : t.privacy
    return (
      <div className="activity prepare">
        <div className="practice-nav">
          <button className="tool square" aria-label={t.back} onClick={() => send({ type: 'home' })}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <h1 tabIndex={-1}>{t.ready}</h1>
          {repeat && <Repeat label={t.repeat} onClick={repeat} />}
        </div>
        <p className="detail">{t.prepare}</p>
        <div className="move-select" role="group" aria-labelledby="movement-question">
          <p id="movement-question" className="instruction">{t.personal}</p>
          <div className="movement-choices">
            {(['horizontal', 'vertical'] as const).map(axis => {
              const Icon = axis === 'horizontal' ? ArrowLeftRight : ArrowUpDown
              const selected = session.axis === axis
              return <button key={axis} type="button" className="movement-option"
                aria-pressed={selected} onClick={() => send({ type: axis })}>
                <Icon className="axis-icon" aria-hidden="true" />
                <span>{axis === 'horizontal' ? t.sideToSide : t.upDown}</span>
                {selected && <Check className="chosen" aria-hidden="true" />}
              </button>
            })}
          </div>
        </div>
        <div className="camera-choice">
          <Switch label={t.guidance} checked={session.camera} onToggle={() => send({ type: 'camera' })} describedBy="camera-help" />
          <p id="camera-help" role="status" className="detail">{hint}</p>
        </div>
        <div className="action-stack">
          <button className="action primary" disabled={!session.axis} onClick={() => send({ type: 'start' })}>
            <Play fill="currentColor" aria-hidden="true" /> {pending ? t.timedStart : t.start}
          </button>
          {help}
        </div>
      </div>
    )
  }
  if (phase === 'clarity') {
    return (
      <div className="activity clarity-view">
        <div className="review-kicker">
          <span>{t.round} {elapsedMs / BLOCK_MS} / {PRACTICE_MS / BLOCK_MS}</span>
          {repeat && <Repeat label={t.repeat} onClick={repeat} />}
        </div>
        <h1 tabIndex={-1}>{t.clarityTitle}</h1>
        <p className="instruction">{t.clarityHint}</p>
        {measured && <div className="movement-report">
          {count(session.cycles)}
          <p className="detail">{t.observed}</p>
        </div>}
        <div className="action-stack">
          <button className="action primary" onClick={() => send({ type: 'clear' })}>{t.clearComfortable}</button>
          <button className="action secondary" onClick={() => send({ type: 'restNow' })}>{t.restNow}</button>
          {help}
        </div>
      </div>
    )
  }
  if (phase === 'done') {
    const stopped = !session.demo && session.last?.outcome === 'stopped'
    const FinishIcon = stopped ? Pause : CircleCheck
    return (
      <div className="activity finish">
        {session.demo && <p className="demo-label">{t.demoVideo}</p>}
        <FinishIcon className="finish-check" aria-hidden="true" />
        <h1 tabIndex={-1}>{stopped ? t.restTitle : t.complete}</h1>
        <p className="instruction">{stopped ? t.restHint : t.takeTime}</p>
        {!session.demo && session.last?.cycles !== undefined && <div className="movement-report">
          {count(session.last.cycles)}
          <p className="detail">{t.observed}</p>
        </div>}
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
    <div className={'activity practice-view' + (session.demo ? '' : ' guided')}>
      <div className="practice-caption">
        {session.demo ? <span className="demo-label">{t.demoVideo}</span> :
          <span className="round-label">{t.round} {round} / {PRACTICE_MS / BLOCK_MS}</span>}
        <p className="clock" role="timer">{clockText(remainingSeconds(PRACTICE_MS, elapsedMs))}</p>
      </div>
      <h1 tabIndex={-1} aria-live="polite">
        {slower ? <span role="status" className="text-berry">{t.slower}</span>
          : paused ? t.paused : phase !== 'focus' ? t.rest : session.demo ? t.focus : t.ready}
      </h1>
      {!session.demo && <div className="motion-axis">
        {!paused && phase === 'focus' && <>
          <Direction strokeWidth={2.3} aria-hidden="true" />
          <span>{movementLabel}</span>
        </>}
      </div>}
      <div className="anchor-slot">
        {canShowLeaves && session.leaves && <PeripheralLeaves history={history} />}
        {!paused && phase === 'focus' && <VisualAnchor />}
      </div>
      <div className="cue-slot">
        {measured && !session.demo && !paused && tracking === 'live' && count(session.cycles)}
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
