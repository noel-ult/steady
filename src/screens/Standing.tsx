import { ChevronRight, Footprints, GlassWater, Pill, Toilet, Video, VideoOff } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { Horizon } from '../components/Horizon'
import { UnwellButton } from '../components/UnwellButton'
import { Repeat } from '../components/Repeat'
import { Switch } from '../components/Switch'
import { STANDING_MS, remainingSeconds } from '../session/clock'
import type { Session, Intent } from '../session/machine'
import { intentions } from '../types'

const icons = { water: GlassWater, medicine: Pill, restroom: Toilet, walk: Footprints }

export function Standing({ t, session, send, repeat, listening }: {
  t: Copy, session: Session, send: (event: Intent) => void, repeat?: () => void, listening: boolean
}) {
  const { phase, paused, intention, tracking, camera, issue } = session
  const help = <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
  const exits = <>
    <button className="action secondary" onClick={() => send({ type: 'home' })}>{t.stay}</button>
    {help}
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
  const reviewing = phase === 'seated'
  const cameraText = tracking === 'live' ? (session.moving ? t.moved : t.faceVisible)
    : tracking === 'loading' ? t.loading : tracking === 'lost' ? t.lost
    : issue ? (reviewing ? t[issue] : t.noTracking) : ''
  // Keep an identical footprint before and after loss, including at large
  // text sizes. A tap meant for camera off must never become confirmation.
  const labels = [t.faceVisible, t.moved, t.loading, t.lost, ...(reviewing
    ? [t.denied, t.noCamera, t.model, t.tracking, t.unavailable] : [t.noTracking])]
  const status = (
    <div className={'camera-message' + (cameraText ? '' : ' invisible')}>
      {camera ? <Video aria-hidden="true" /> : <VideoOff aria-hidden="true" />}
      <span className="camera-copy" aria-hidden="true">
        {labels.map(label => <span key={label} data-size={label} />)}
        <span>{cameraText}</span>
      </span>
      {!reviewing && (camera ?
        <button type="button" onClick={() => send({ type: 'cameraOff' })} aria-label={t.cameraStop}>
          <VideoOff aria-hidden="true" />
        </button> : <span className="camera-button-space" aria-hidden="true" />)}
    </div>
  )
  // Announce loss or recovery once. Per-frame movement labels should never
  // interrupt a spoken question or ask the user to look down at the screen.
  const availability = <span className="sr-only" role="status">
    {tracking === 'live' ? t.faceVisible : issue ? t[issue] + ' ' + t.noTracking : cameraText}
  </span>
  if (phase === 'seated') {
    return (
      <div className="activity stand-view seated-review">
        <div className="choose-title">
          <h1 tabIndex={-1} aria-describedby="intention-cue">{reminder}</h1>
          {replay}
        </div>
        <p id="intention-cue" className="instruction">{t.seatedQuestion}</p>
        <div className="camera-choice">
          <Switch label={t.watchMovement} checked={camera} describedBy="standing-privacy"
            onToggle={() => send({ type: 'camera' })} />
          <p className="detail" id="standing-privacy">{t.visibleOnly}</p>
          {availability}
          {status}
        </div>
        <div className="action-stack">
          <button className="action primary" onClick={() => send({ type: 'well' })}>{t.well}</button>
          {exits}
        </div>
      </div>
    )
  }
  if (phase === 'rise' || phase === 'afterRise') {
    const followUp = phase === 'afterRise'
    return (
      <div className={'activity stand-view ' + (followUp ? 'after-rise' : 'rising-view')}>
        <div className="stand-prompt">
          <div className="choose-title">
            <p className="intention-title">{reminder}</p>
            {followUp && replay}
          </div>
          <h1 key={phase} tabIndex={-1} aria-describedby="support-note">
            {followUp ? t.howNow : <><span className="if-standing">{t.ifStand} </span>{t.rise}</>}
          </h1>
          <p id="support-note" className="instruction">{followUp ? t.sitAgain : t.wait}</p>
        </div>
        <Horizon />
        {availability}
        {status}
        <div className="camera-copy detail">
          <span data-size={t.noReach} aria-hidden="true" />
          <span data-size={t.finishVoice} aria-hidden="true" />
          <p>{followUp && listening ? t.finishVoice : t.noReach}</p>
        </div>
        <div className="action-stack">
          {help}
          {/* A press on Stop cannot become an affirmative answer when the prompt changes. */}
          {followUp ? (
            <button key="answer" className="action secondary" onClick={() => send({ type: 'reportedOkay' })}>{t.okayNow}</button>
          ) : (
            <button key="stop" className="action secondary" onClick={() => send({ type: 'home' })}>{t.stop}</button>
          )}
        </div>
      </div>
    )
  }
  const prompt = paused ? t.paused : phase === 'check' ? t.steady : phase === 'settle' ? t.settle : t.breathe
  return (
    <div className="activity stand-view seated-timer">
      <div className="intention-top">
        <span className={'intention-icon' + (paused ? ' invisible' : '')}><Icon strokeWidth={1.6} aria-hidden="true" /></span>
        {/* A second tap on Resume must never hit the readiness confirmation. */}
        {paused
          ? <button className="action primary resume-guide" onClick={() => send({ type: 'resume' })}>{t.resume}</button>
          : replay}
      </div>
      <div className="stand-prompt" aria-live="polite">
        <h1 className="intention-title" tabIndex={-1} aria-describedby="intention-cue">{reminder}</h1>
        <div className="stand-copy instruction">
          {/* Measure every cue before timing begins, including at 200% text. */}
          {[t.breathe, t.settle, t.steady, t.paused].map(text =>
            <span key={text} aria-hidden="true">{text}</span>
          )}
          <p id="intention-cue">{prompt}</p>
        </div>
      </div>
      <Horizon />
      {availability}
      {status}
      <div className="action-stack">
        <div className="standing-choice">
          {/* Reserve the next button's space so that neither exit shifts under a finger. */}
          <span aria-hidden="true" className="action">{t.yes}</span>
          <span aria-hidden="true" className="stand-clock">30 {t.seconds}</span>
          {phase === 'check' ? (
            <button className="action primary" onClick={() => send({ type: 'steady' })}>{t.yes}</button>
          ) : (
            <div className="stand-clock" role="timer">{seconds} {seconds === 1 ? t.second : t.seconds}</div>
          )}
        </div>
        {exits}
      </div>
    </div>
  )
}
