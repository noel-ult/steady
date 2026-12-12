import { ArrowRight, Check, Coffee, Fish, Flower2, House, Leaf, Pause, Play, Square, Sun } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { LivePortrait } from '../components/LivePortrait'
import { Repeat } from '../components/Repeat'
import { Switch } from '../components/Switch'
import { UnwellButton } from '../components/UnwellButton'
import type { MotionHistory } from '../family/summary'
import { GUIDE_ROUNDS, question, type Picture } from '../session/guide'
import type { Intent, Session } from '../session/machine'

const pictures = { sun: Sun, leaf: Leaf, house: House, cup: Coffee, flower: Flower2, fish: Fish }

function PictureIcon({ picture, label }: { picture: Picture, label?: string }) {
  const Icon = pictures[picture]
  return <span className={'picture-icon icon-' + picture} role={label ? 'img' : undefined}
    aria-label={label} aria-hidden={!label}><Icon aria-hidden="true" strokeWidth={1.7} /></span>
}

export function LiveGuide({ session, t, history, repeat, send, reducedMotion }: {
  session: Session, t: Copy, history: MotionHistory, repeat?: () => void,
  send: (action: Intent) => void, reducedMotion: boolean
}) {
  const { guide: g, camera, paused, phase, issue } = session
  if (!g) return null
  const round = g.round + 1
  const { target, choices } = question(g)
  const lastRound = round === GUIDE_ROUNDS
  const help = <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
  const stop = <button className="action secondary guide-stop" onClick={() => send({ type: 'finishGuide' })}>
    <Square aria-hidden="true" />{phase === 'look' ? t.stop : t.restNow}
  </button>
  function heading(title: string) {
    return <div className="guide-heading">
      {phase !== 'result' && <span className="guide-step"><span>{t.round} </span>{round} / {GUIDE_ROUNDS}</span>}
      <h1 tabIndex={-1}>{title}</h1>
      {repeat && !paused && <Repeat label={t.repeat} onClick={repeat} />}
    </div>
  }
  if (phase === 'look') {
    const Control = paused ? Play : Pause
    // Keep the same space on automatic fallback. A disappearing camera
    // must not move the picture or put another control under someone's hand.
    const mirror = (camera || session.tracking === 'timed') && !paused && !reducedMotion
    return <div className={'activity coach guide-look' + (mirror ? ' has-live' : '')}>
      {heading(paused ? t.paused : t.pictureTitle)}
      <div className="picture-area">
        <div className="guide-picture" data-picture={target}>
          <PictureIcon picture={target} label={t[target]} />
        </div>
        {mirror && <LivePortrait t={t} session={session} history={history} />}
      </div>
      <div className="coach-body">
        <p className="instruction">{paused ? t.cameraRest : t.pictureHint}</p>
        {!reducedMotion && !paused && <div className="camera-choice">
          <Switch label={t.mirrorChoice} checked={camera} describedBy="guide-camera"
            onToggle={() => send({ type: 'camera' })} />
          <p className="detail" id="guide-camera" role="status">
            {camera ? (session.tracking === 'lost' ? t.lost : t.cameraOnly)
              : issue ? t[issue] : t.mirrorHint}
          </p>
        </div>}
        <div className="action-stack">
          {!paused && <button className="action primary guide-next" onClick={() => send({ type: 'nextPicture' })}>
            {t.pictureNext}<ArrowRight aria-hidden="true" />
          </button>}
          <div className="action-row">
            <button className={'action guide-pause ' + (paused ? 'primary' : 'secondary')}
              onClick={() => send({ type: paused ? 'resume' : 'pause' })}>
              <Control aria-hidden="true" />{paused ? t.resume : t.pause}
            </button>
            {stop}
          </div>
          {help}
        </div>
      </div>
    </div>
  }
  if (phase === 'recall') return <div className="activity coach guide-recall">
    {heading(t.questionTitle)}
    <div className="picture-options">
      {choices.map((picture, index) => <button className="action picture-choice secondary" key={picture}
        data-picture={picture} onClick={() => send({ type: index ? 'secondPicture' : 'firstPicture' })}>
        <PictureIcon picture={picture} />
        <span>{t[picture]}</span>
      </button>)}
    </div>
    <div className="action-stack">
      <button className="action secondary skip-picture" onClick={() => send({ type: 'skipPicture' })}>{t.skipQuestion}</button>
      {stop}
      {help}
    </div>
  </div>
  if (phase === 'comfort') return <div className="activity coach guide-comfort">
    {heading(t.pictureComfort)}
    <div className="answer-review">
      <PictureIcon picture={target} />
      <p>{g.response === 'match' ? t.correctPicture : t.previousPicture}<strong>{t[target]}</strong></p>
    </div>
    {g.cameraNext && !lastRound && <p className="detail">{t.cameraNext}</p>}
    <div className="action-stack">
      <button className="action primary guide-continue" onClick={() => send({ type: 'comfortable' })}>
        {t.clearComfortable}{lastRound ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
      </button>
      {stop}
      {help}
    </div>
  </div>

  const { motion } = g
  const seconds = Math.floor(motion.trackedMs / 1000)
  return <div className="activity coach guide-result">
    {heading(t.guideResult)}
    <dl className="guide-outcome">
      <div><dt>{t.answeredMatch}</dt><dd data-metric="matches">{g.answered ? g.matched + ' / ' + g.answered : t.skippedAll}</dd></div>
      <div><dt>{t.feltComfortable}</dt><dd data-metric="comfortable">{g.comfortable} / {GUIDE_ROUNDS}</dd></div>
      {motion.trackedMs > 0 && <>
        <div><dt>{t.cameraSeconds}</dt><dd data-metric="time">{seconds || '< 1'} {seconds <= 1 ? t.second : t.seconds}</dd></div>
        {g.referenced && <div><dt>{t.returnsObserved}</dt><dd data-metric="returns">{motion.returns}</dd></div>}
      </>}
    </dl>
    <div className="outcome-actions">
      {(!motion.trackedMs || !g.referenced) && <p className="detail">{!motion.trackedMs ? t.noReadings : t.notSettled}</p>}
      <p className="instruction">{t.guideLimit}</p>
      <div className="action-stack">
        <button className="action primary guide-done" onClick={() => send({ type: 'home' })}>
          <House aria-hidden="true" />{t.done}
        </button>
        {help}
      </div>
    </div>
  </div>
}
