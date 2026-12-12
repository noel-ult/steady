import {
  Armchair, ArrowLeft, ArrowLeftRight, ArrowUpDown, Bed, Check, ChevronRight, CircleEllipsis,
  CirclePlay, House, Pause, Play, RotateCcw, ScanFace, Video, VideoOff, ChevronLeft,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Copy } from '../accessibility/translations'
import { CoachHead } from '../components/CoachHead'
import { LivePortrait } from '../components/LivePortrait'
import { Repeat } from '../components/Repeat'
import { Switch } from '../components/Switch'
import { ShiftTargets, useExampleStep } from '../components/ShiftTargets'
import { UnwellButton } from '../components/UnwellButton'
import { VisualAnchor } from '../components/VisualAnchor'
import type { MotionHistory } from '../family/summary'
import type { Intent, Session } from '../session/machine'
import { examplePose, mirrorPose } from '../session/lesson'
import { shiftExamplePose } from '../session/shiftLesson'
import { patterns } from '../types'
import { skills, skillInfo } from '../session/routine'

interface CoachProps {
  t: Copy
  session: Session
  send: (intent: Intent) => void
  repeat?: () => void
  history: MotionHistory
  reducedMotion: boolean
}

const choices = {
  gettingUp: { Icon: Armchair, label: 'onRising' },
  rolling: { Icon: Bed, label: 'inBed' },
  unsure: { Icon: CircleEllipsis, label: 'different' },
} as const

export function Mirror({ history, t, enabled, live }: {
  history: MotionHistory, t: Copy, enabled: boolean, live: boolean
}) {
  return (
    <figure className={'coach-portrait' + (live ? ' mirror-portrait' : '')}>
      <div className="model-box">
        <CoachHead pose={enabled ? () => mirrorPose(history.latest(), performance.now()) : undefined} />
      </div>
      <figcaption>{live && <ScanFace aria-hidden="true" />}{live ? t.liveModel : t.guideModel}</figcaption>
    </figure>
  )
}

// Reserve the height of the longest possible status in the selected language.
// Reacquiring a face must never put Start under a finger reaching for Help.
export function CameraHint({ t, welcome = false, children }: { t: Copy, welcome?: boolean, children: ReactNode }) {
  const variants = [t.noCamera, t.denied, t.model, t.tracking, t.unavailable].map(reason => welcome ? reason : reason + ' ' + t.timed)
  return <div className="camera-hint">
    {[...variants, ...(welcome ? [t.mirrorHint, t.cameraLoading] : [t.waiting, t.privacy])].map(text =>
      <span className="detail" key={text} aria-hidden="true" data-size={text} />
    )}
    <p className="detail" id={welcome ? 'mirror-info' : 'camera-help'} role="status">{children}</p>
  </div>
}

export function Coach({ t, session, send, repeat, history, reducedMotion }: CoachProps) {
  const { phase, paused, camera, tracking, issue, lesson, lessonStart, twoTargets } = session
  const example = twoTargets && phase === 'example' && !paused && lesson === 'watchTurn'
  const step = useExampleStep(example && !reducedMotion ? lessonStart : undefined)
  const home = () => send({ type: 'home' })
  const back = phase === 'planFirst' ? home : () => send({ type: 'coachBack' })
  const help = <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
  const finish = <button className="action primary finish-guide" onClick={home}>
    <House aria-hidden="true" /> {t.done}
  </button>
  const watch = <button className="action secondary watch-example" onClick={() => send({ type: 'watch' })}>
    <CirclePlay aria-hidden="true" />{t.showDemo}
  </button>
  const taught = <button className="action secondary taught-exercise" onClick={() => send({ type: 'taught' })}>
    {t.learned}<ChevronRight aria-hidden="true" />
  </button>
  function heading(title: string, description?: string) {
    return <div className="practice-nav">
      <button className="tool square" aria-label={t.back} onClick={back}><ArrowLeft aria-hidden="true" /></button>
      <h1 tabIndex={-1} aria-describedby={description}>{title}</h1>
      {repeat && !paused ? <Repeat label={t.repeat} onClick={repeat} /> : <span className="empty-tool" />}
    </div>
  }
  const guide = (child?: ReactNode) => {
    if (phase !== 'welcome' && phase !== 'example') return <figure className="coach-portrait">
      <div className="model-box"><CoachHead /></div>
      <figcaption>{t.guideModel}</figcaption>
    </figure>
    if (twoTargets) return <figure className="coach-portrait picture-lesson">
      <ShiftTargets t={t} cue={example && !reducedMotion ? step : undefined} vertical={session.axis === 'vertical'}>
        <div className="model-box">
          <CoachHead pose={example && !reducedMotion ? () => shiftExamplePose(performance.now() - (lessonStart ?? 0), session.axis) : undefined}
            illustration={shiftExamplePose(lesson === 'watchEnd' ? 12000 : 5200, session.axis)} />
        </div>
      </ShiftTargets>
      <figcaption>{reducedMotion ? t.stillModel : t.eyesFirst + ' · ' + t.headFollows}</figcaption>
    </figure>
    return <figure className="coach-portrait target-lesson">
      <div className="model-box">{child ?? <CoachHead illustration={{ yaw: 17, pitch: 0 }} fixedGaze />}</div>
      <div className="example-target"><VisualAnchor /></div>
      <figcaption>
        <span>{reducedMotion ? t.stillModel : t.headMoves}</span>
        <span>{t.eyesOn}</span>
      </figcaption>
    </figure>
  }
  if (phase === 'welcome') {
    const live = tracking === 'live'
    const hint = tracking === 'loading' ? t.cameraLoading : tracking === 'lost' ? t.lost
      : issue ? t[issue]
      : live ? t.cameraOnly : t.mirrorHint
    return <div className="activity coach coach-welcome beside">
      {heading(t.seatTitle, 'seat-copy')}
      <div className="coach-select">
        <div className="exercise-choice" role="group" aria-label={t.targetChoice}>
          {(['oneTarget', 'twoTargets'] as const).map(type => {
            const selected = (type === 'twoTargets') === !!twoTargets
            return <button type="button" key={type} aria-pressed={selected}
              onClick={() => send({ type })}>{selected && <Check aria-hidden="true" />} {t[type]}</button>
          })}
        </div>
        {camera && !reducedMotion ? <LivePortrait history={history} t={t} session={session} /> : guide()}
      </div>
      <div className="coach-body">
        <div id="seat-copy">
          <p className="vor-name">{twoTargets ? t.shiftTitle : t.vorName}</p>
          <p className="instruction">{camera ? t.mirrorIntro : twoTargets ? t.shiftAbout : t.sitWell}</p>
        </div>
        <div className="welcome-stack">
          {!reducedMotion && <div className="camera-choice">
            <Switch label={t.mirrorChoice} checked={camera} describedBy="mirror-info"
              onToggle={() => send({ type: 'camera' })} />
            <CameraHint t={t} welcome>{camera ? <Video aria-hidden="true" />
              : issue ? <VideoOff aria-hidden="true" /> : null}{hint}</CameraHint>
          </div>}
          <div className="action-stack">
            <button className="action primary live-start" onClick={() => send({ type: 'watch' })}>
              <Play aria-hidden="true" />{t.startGuide}
            </button>
            {taught}
            <button className="action secondary coach-begin" onClick={() => send({ type: 'supported' })}>
              {t.adviceExamples}<ChevronRight aria-hidden="true" />
            </button>
            {help}
          </div>
        </div>
      </div>
    </div>
  }
  if (phase === 'pattern') {
    return <div className="activity coach coach-pattern">
      {heading(t.feelingQuestion, 'past')}
      <p id="past" className="detail">{t.previousEpisodes}</p>
      <div className="intention-list">
        {patterns.map(key => {
          const { Icon, label } = choices[key]
          return <button key={key} className="action secondary intention" data-pattern={key}
            onClick={() => send({ type: key })}>
            <span className="intention-icon"><Icon strokeWidth={1.7} aria-hidden="true" /></span>
            <span>{t[label]}</span><ChevronRight aria-hidden="true" />
          </button>
        })}
      </div>
      <div className="action-stack">{watch}{help}</div>
    </div>
  }
  if (phase === 'advice' && session.pattern) {
    return <div className="activity coach coach-advice beside">
      {heading(t[choices[session.pattern].label], 'advice-copy')}
      {guide()}
      <div className="coach-body">
        <p id="advice-copy" className="instruction">{t[session.pattern]}</p>
        <div className="action-stack">{finish}
          {session.pattern === 'gettingUp' && <button className="action secondary open-feet"
            onClick={() => send({ type: 'seatedIntro' })}>{t.feetAndHands}<ChevronRight aria-hidden="true" /></button>}
          {watch}{help}
        </div>
      </div>
    </div>
  }
  if (phase === 'example') {
    const end = lesson === 'watchEnd'
    const pose = reducedMotion || paused || end ? undefined :
      () => examplePose(lesson, performance.now() - (lessonStart ?? 0))
    const illustration = reducedMotion && !paused && !end
      ? (lesson === 'watchTurn' ? { yaw: 20, pitch: 0 } : { yaw: 0, pitch: 15 })
      : undefined
    const Direction = lesson === 'watchTurn' ? ArrowLeftRight : ArrowUpDown
    const Control = end ? RotateCcw : paused ? Play : Pause
    const pictureText = session.axis === 'vertical' && step === 'exampleSunHead' ? t.exampleHigh
      : session.axis === 'vertical' && step === 'exampleLeafHead' ? t.exampleLow : t[step]
    const description = twoTargets ? reducedMotion ? t.shiftAbout : pictureText : lesson === 'watchNod' ? t.modelNod : t.modelTurn
    const descriptions = twoTargets
      ? [t.shiftAbout, t.exampleSunEyes, t.exampleSunHead, t.exampleLeafEyes, t.exampleLeafHead]
      : [t.modelTurn, t.modelNod]
    const tour = session.tourIndex
    if (tour !== undefined) {
      const skill = skills[tour]
      return <div className="session-page watch-routine" data-skill={skill}>
        {heading(t.stayStill, 'model-note')}
        <p id="model-note" className="instruction">{end ? t.modelEnd : t.modelNote}</p>
        <div className="tour-content">
          <div className="tour-head">
            {end ? <ul className="tour-end">
              {skills.map(item => <li key={item}>{t[skillInfo[item].label]}</li>)}
            </ul> : guide(<CoachHead pose={pose} illustration={illustration} fixedGaze />)}
          </div>
          <div className="tour-details">
            <div role="status" aria-atomic="true" className="tour-status">
              <h2>{end ? t.routineTitle : (tour + 1) + ' / ' + skills.length + ' · ' + t[skillInfo[skill].label]}</h2>
              <p>{paused ? t.paused : end ? t.selectionHint : description}</p>
            </div>
            {end ? <button className="action secondary rewatch-set" onClick={() => send({ type: 'rewatch' })}>
              <RotateCcw aria-hidden="true" />{t.replayGuide}
            </button> : <div className="tour-controls">
              <button className="tool square" type="button" disabled={paused || tour === 0} aria-label={t.previousWord}
                onClick={() => send({ type: 'previousExample' })}><ChevronLeft aria-hidden="true" /></button>
              <button className="action secondary control-example" onClick={() => send({ type: paused ? 'resume' : 'pause' })}>
                <Control aria-hidden="true" />{paused ? t.resume : t.pause}
              </button>
              <button className="tool square" type="button" disabled={paused} aria-label={t.nextWord}
                onClick={() => send({ type: 'nextExample' })}><ChevronRight aria-hidden="true" /></button>
            </div>}
            {end && <button className="action primary choose-routine" onClick={() => send({ type: 'selectRoutine' })}>
              {t.chooseMy}<ChevronRight aria-hidden="true" />
            </button>}
            <button className="action secondary finish-guide" onClick={() => send({ type: 'finishLesson' })}>
              {t.endAdvice}
            </button>
          </div>
        </div>
        {help}
      </div>
    }
    return <div className="activity coach coach-example beside">
      {heading(t.stayStill, 'model-note')}
      {guide(<CoachHead pose={pose} illustration={illustration} fixedGaze />)}
      <div className="coach-body">
        <p id="model-note" className="instruction">{t.modelNote}</p>
        <div className="example-description">
          {[...descriptions, t.modelEnd, t.paused].map(text =>
            <span key={text} aria-hidden="true">{text}</span>
          )}
          <p role="status">
            {!twoTargets && !paused && !end && <Direction aria-hidden="true" />}
            <span>{paused ? t.paused : end ? t.modelEnd : description}</span>
          </p>
        </div>
        <button type="button" className="control-example"
          onClick={() => send({ type: end ? 'rewatch' : paused ? 'resume' : 'pause' })}>
          <Control aria-hidden="true" />{end ? t.replayGuide : paused ? t.resumeGuide : t.pauseGuide}
        </button>
        <div className="action-stack">
          <button className="action primary" onClick={() => send({ type: 'finishLesson' })}>{t.endAdvice}</button>
          {taught}
          {help}
        </div>
      </div>
    </div>
  }
  if (phase === 'target') {
    return <div className="activity coach coach-target">
      {heading(session.routine ? t[skillInfo[session.routine[0]].label] : t.beforePractice, 'target-check')}
      <div className="target-test">{twoTargets ? <ShiftTargets t={t} vertical={session.axis === 'vertical'} /> : <VisualAnchor />}</div>
      <p className="instruction" id="target-check">{twoTargets ? t.shiftCheck : t.lookStill}</p>
      <div className="action-stack">
        <button className="action primary target-clear" onClick={() => send({ type: 'clear' })}>{t.clearComfortable}</button>
        <button className="action secondary" onClick={() => send({ type: 'restNow' })}>{t.restNow}</button>
        {help}
      </div>
    </div>
  }
  return <div className="activity coach coach-finish beside">
    {heading(t.endTitle, 'plan-copy')}
    {guide()}
    <div className="coach-body">
      <p id="plan-copy" className="instruction">{t.planFirst}</p>
      <div className="action-stack">{finish}{help}</div>
    </div>
  </div>
}
