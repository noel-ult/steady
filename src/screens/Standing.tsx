import { ChevronRight, Footprints, GlassWater, Pill, Toilet } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { Horizon } from '../components/Horizon'
import { UnwellButton } from '../components/UnwellButton'
import { Repeat } from '../components/Repeat'
import { STANDING_MS, remainingSeconds } from '../session/clock'
import type { Session, Intent } from '../session/machine'
import { intentions } from '../types'

const icons = { water: GlassWater, medicine: Pill, restroom: Toilet, walk: Footprints }

export function Standing({ t, session, send, repeat }: {
  t: Copy, session: Session, send: (event: Intent) => void, repeat?: () => void
}) {
  const { phase, paused, intention } = session
  const exits = <>
    <button className="action secondary" onClick={() => send({ type: 'home' })}>
      {phase === 'rise' ? t.done : t.stay}
    </button>
    <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
  </>
  const replay = repeat && !paused && <Repeat label={t.repeat} onClick={repeat} />
  if (!intention) {
    return (
      <div className="activity stand-view choose-view">
        <div className="choose-title">
          <h1 tabIndex={-1}>{t.choose}</h1>
          {replay}
        </div>
        <div className="intention-list">
          {intentions.map(choice => {
            const Icon = icons[choice]
            return (
              <button className="action secondary intention" key={choice} onClick={() => send({ type: choice })}>
                <span className="intention-icon"><Icon strokeWidth={1.65} aria-hidden="true" /></span>
                <span>{t[choice]}</span>
                <ChevronRight aria-hidden="true" />
              </button>
            )
          })}
        </div>
        <div className="action-stack">{exits}</div>
      </div>
    )
  }

  const seconds = remainingSeconds(STANDING_MS, session.elapsedMs)
  const Icon = icons[intention]
  // Keep the reminder descriptive while the user is still seated.
  const reminder = intention === 'walk' ? t.walkReminder : t[intention]
  const prompt = paused ? t.paused : phase === 'check' ? t.steady : phase === 'settle' ? t.settle : t.breathe
  return (
    <div className="activity stand-view">
      <div className="intention-top">
        <span className={'intention-icon' + (paused ? ' invisible' : '')}><Icon strokeWidth={1.6} aria-hidden="true" /></span>
        {/* A second tap on Resume must never hit the readiness confirmation. */}
        {paused
          ? <button className="action primary resume-guide" onClick={() => send({ type: 'resume' })}>{t.resume}</button>
          : replay}
      </div>
      <div className="stand-prompt" aria-live="polite">
        {phase === 'rise' ? <>
          <p className="intention-title">{reminder}</p>
          <h1 tabIndex={-1}>{t.rise}</h1>
          <p className="instruction">{t.wait}</p>
        </> : <>
          <h1 className="intention-title" tabIndex={-1} aria-describedby="intention-cue">{reminder}</h1>
          <div className="stand-copy instruction">
            {/* Measure every cue before timing begins, including at 200% text. */}
            {[t.breathe, t.settle, t.steady, t.paused].map(text =>
              <span key={text} aria-hidden="true">{text}</span>
            )}
            <p id="intention-cue">{prompt}</p>
          </div>
        </>}
      </div>
      <Horizon />
      <div className="action-stack">
        {phase !== 'rise' && <div className="standing-choice">
          {/* Reserve the next button's space so that neither exit shifts under a finger. */}
          <span aria-hidden="true" className="action">{t.yes}</span>
          <span aria-hidden="true" className="stand-clock">30 {t.seconds}</span>
          {phase === 'check' ? (
            <button className="action primary" onClick={() => send({ type: 'steady' })}>{t.yes}</button>
          ) : (
            <div className="stand-clock" role="timer">{seconds} {seconds === 1 ? t.second : t.seconds}</div>
          )}
        </div>}
        {exits}
      </div>
    </div>
  )
}
