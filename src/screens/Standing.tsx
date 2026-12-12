import type { Copy } from '../accessibility/translations'
import { Horizon } from '../components/Horizon'
import { UnwellButton } from '../components/UnwellButton'
import { Repeat } from '../components/Repeat'
import { FEET_MS, STANDING_MS, remainingSeconds } from '../session/clock'
import type { Session, Intent } from '../session/machine'

export function Standing({ t, session, send, repeat }: {
  t: Copy, session: Session, send: (event: Intent) => void, repeat?: () => void
}) {
  const { phase, paused } = session
  const seconds = remainingSeconds(phase === 'feet' ? FEET_MS : STANDING_MS, session.elapsedMs)
  const title = paused ? t.paused : phase === 'rise' ? t.rise : t.stay
  const instructions = { feet: t.feet, settle: t.settle, check: t.steady, rise: t.wait }
  const prompt = paused ? t.stay : instructions[phase as keyof typeof instructions]
  return (
    <div className="activity stand-view">
      <div className="replay-space">
        {repeat && !paused && <Repeat label={t.repeat} onClick={repeat} />}
      </div>
      <div className="stand-prompt" aria-live="polite">
        <h1 tabIndex={-1}>{title}</h1>
        <div className="stand-copy instruction">
          {/* Reserve the space of the longest translated prompt before the clock starts. */}
          <span aria-hidden="true">{t.feet}</span>
          <span aria-hidden="true">{t.settle}</span>
          <span aria-hidden="true">{t.steady}</span>
          <p>{prompt}</p>
        </div>
      </div>
      <Horizon />
      <div className="action-stack">
        <div className="standing-choice">
          {/* The countdown becomes the confirmation. Neither exit moves underneath a finger. */}
          <span aria-hidden="true" className="action">{t.yes}</span>
          <span aria-hidden="true" className="stand-clock">15 {t.seconds}</span>
          {paused ? (
            <button className="action primary" onClick={() => send({ type: 'resume' })}>{t.resume}</button>
          ) : phase === 'check' ? (
            <button className="action primary" onClick={() => send({ type: 'steady' })}>{t.yes}</button>
          ) : phase !== 'rise' && (
            <div className="stand-clock" role="timer">{seconds} {seconds === 1 ? t.second : t.seconds}</div>
          )}
        </div>
        <button className="action secondary" onClick={() => send({ type: 'home' })}>
          {phase === 'rise' ? t.done : t.stay}
        </button>
        <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
      </div>
    </div>
  )
}
