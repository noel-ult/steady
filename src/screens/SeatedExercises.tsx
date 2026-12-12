import {
  ArrowLeft, ArrowLeftRight, ArrowUpDown, Check, ChevronRight, CircleCheck, CircleHelp, CirclePlay,
  Footprints, House, Leaf, Pause, Play, Repeat2, Square, Sun, Video,
} from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { CoachHead } from '../components/CoachHead'
import { Repeat } from '../components/Repeat'
import { SeatedMotion } from '../components/SeatedMotion'
import { ShiftTargets } from '../components/ShiftTargets'
import { UnwellButton } from '../components/UnwellButton'
import { VisualAnchor } from '../components/VisualAnchor'
import { BLOCK_MS, clockText, remainingSeconds } from '../session/clock'
import type { Intent, Session } from '../session/machine'
import { practiceDuration, skillInfo, skills, type Skill } from '../session/routine'
import { nextSeatedMove, seatedMoves, SEATED_STEP_MS } from '../session/seated'

type Props = {
  t: Copy
  session: Session
  send: (action: Intent) => void
  repeat?: () => void
}

const skillGoal = { turn: 'turnGoal', nod: 'nodGoal', sideShift: 'sideGoal', verticalShift: 'verticalGoal' } as const
const seatedCue = { toes: 'toesCue', heels: 'heelsCue', hands: 'handsCue' } as const

function SkillIcon({ skill }: { skill: Skill }) {
  const { twoTargets, axis } = skillInfo[skill]
  const Icon = axis === 'vertical' ? ArrowUpDown : ArrowLeftRight
  return <span className={'skill-icon ' + skill} aria-hidden="true">
    {twoTargets ? <><Sun /><Leaf /></> : <Icon />}
  </span>
}

function ActivityNav({ t, title, repeat, back, description }: {
  t: Copy, title: string, repeat?: () => void, back: () => void, description?: string
}) {
  return <div className="practice-nav">
    <button type="button" className="tool square" aria-label={t.back} onClick={back}><ArrowLeft aria-hidden="true" /></button>
    <h1 tabIndex={-1} aria-describedby={description}>{title}</h1>
    {repeat ? <Repeat label={t.repeat} onClick={repeat} /> : <span className="empty-tool" />}
  </div>
}

function Safety({ t, send }: Pick<Props, 't' | 'send'>) {
  return <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
}

export function ExerciseMenu({ t, send, repeat }: Props) {
  return <div className="session-page activity-menu">
    <ActivityNav t={t} title={t.seatedTitle} repeat={repeat} back={() => send({ type: 'home' })} />
    <div className="exercise-entries">
      <section className="head-entry">
        <div className="entry-title">
          <div className="model-box"><CoachHead /></div>
          <div><h2>{t.routineTitle}</h2><p>{t.fourSkills}</p></div>
        </div>
        <ul className="exercise-list">
          {skills.map(skill => <li key={skill}><SkillIcon skill={skill} />{t[skillInfo[skill].label]}</li>)}
        </ul>
        <div className="entry-actions">
          <button className="action primary choose-routine" onClick={() => send({ type: 'selectRoutine' })}>
            {t.chooseMy}<ChevronRight aria-hidden="true" />
          </button>
          <button className="action secondary watch-set" onClick={() => send({ type: 'tour' })}>
            <CirclePlay aria-hidden="true" />{t.watchSet}
          </button>
        </div>
      </section>
      <section className="feet-entry">
        <div className="entry-title">
          <span className="feet-mark"><Footprints aria-hidden="true" /></span>
          <div><h2>{t.activityAfter}</h2><p>{t.seatedDuration}</p></div>
        </div>
        <div className="feet-preview">
          <SeatedMotion movement="toes" />
          <p>{t.feetDesc}</p>
        </div>
        <button className="action primary open-feet" onClick={() => send({ type: 'seatedIntro' })}>
          {t.startFeet}<ChevronRight aria-hidden="true" />
        </button>
      </section>
    </div>
    <div className="exercise-links">
      <button className="single-guide" onClick={() => send({ type: 'single' })}>
        <Repeat2 aria-hidden="true" />{t.singleGuide}
      </button>
      <button className="coach-begin" onClick={() => send({ type: 'supported' })}>
        <CircleHelp aria-hidden="true" />{t.adviceExamples}
      </button>
    </div>
    <Safety t={t} send={send} />
  </div>
}

export function SelectRoutine({ t, session: { routine = [] }, send, repeat }: Props) {
  return <div className="session-page plan-picker">
    <ActivityNav t={t} title={t.chooseMy} description="selection-note" repeat={repeat} back={() => send({ type: 'coachBack' })} />
    <p id="selection-note" className="instruction">{t.selectionHint}</p>
    <div className="skill-options" role="group" aria-labelledby="selection-note">
      {skills.map(skill => {
        const selected = routine.includes(skill)
        return <button type="button" key={skill} data-skill={skill} aria-pressed={selected}
          onClick={() => send({ type: 'selectSkill', skill })}>
          <SkillIcon skill={skill} />
          <span><strong>{t[skillInfo[skill].label]}</strong><span>{t[skillGoal[skill]]}</span></span>
          <span className="pick-check" aria-hidden="true">{selected && <Check strokeWidth={3.6} />}</span>
        </button>
      })}
    </div>
    <p className="plan-size" role="status" aria-atomic="true">
      {routine.length ? <>{t.selectedLabel} {routine.length} / {skills.length} · {clockText(routine.length * BLOCK_MS / 1000)}</> : t.selectionEmpty}
    </p>
    <div className="plan-buttons">
      <button type="button" className="action primary taught-set" disabled={!routine.length} onClick={() => send({ type: 'taught' })}>
        {t.confirmSkills}<ChevronRight aria-hidden="true" />
      </button>
      <button className="action secondary watch-set" onClick={() => send({ type: 'tour' })}>
        <CirclePlay aria-hidden="true" />{t.watchSet}
      </button>
    </div>
    <Safety t={t} send={send} />
  </div>
}

export function NextSkill({ t, session, send, repeat }: Props) {
  const { routine, tracking, camera, issue } = session
  const index = session.elapsedMs / BLOCK_MS
  const skill = routine?.[index] ?? (session.twoTargets ? 'sideShift' : session.axis === 'vertical' ? 'nod' : 'turn')
  const { label, axis, twoTargets } = skillInfo[skill]
  const waiting = tracking === 'loading' || tracking === 'lost'
  const preferCamera = camera || session.previewSlot || !!issue
  const leave = <>
    <button type="button" className="action secondary" onClick={() => send({ type: 'restNow' })}>{t.restNow}</button>
    <Safety t={t} send={send} />
  </>
  if (session.phase === 'cameraConnect') return <div className="activity camera-connect">
    <Video className="connect-icon" aria-hidden="true" />
    <h1 tabIndex={-1}>{t.camera} · {t.loading}</h1>
    <p role="status" className="instruction">{t.wakingCamera}</p>
    <div className="action-stack">{leave}</div>
  </div>
  return <div className="activity coach coach-target next-skill">
    <div className="skill-heading">
      <div className="review-kicker">
        <span><span className="skill-kind">{routine ? t.exerciseWord : t.round} </span>{index + 1} / {practiceDuration(routine) / BLOCK_MS}</span>
        {repeat && <Repeat label={t.repeat} onClick={repeat} />}
      </div>
      <h1 tabIndex={-1} aria-describedby="skill-check">{skill === 'verticalShift' ? t.highAndLow : t[label]}</h1>
    </div>
    <div className="target-test">
      {twoTargets ? <ShiftTargets t={t} vertical={axis === 'vertical'} /> : <VisualAnchor />}
    </div>
    <div id="skill-check">
      <p className="instruction">{twoTargets ? t.stillPictures : t.stillLetter}</p>
    </div>
    <div className="action-stack">
      <p id="next-camera" role="status" className={'detail camera-state' + (tracking === 'live' ? ' camera-ready' : '')}>
        {issue ? t[issue] : waiting ? t.wakingCamera
          : camera ? t.camera + ' · ' + (tracking === 'live' ? t.live : t.paused) : t.timedStatus}
      </p>
      <div className="next-actions">
        {camera
          ? <button type="button" className="action primary start-skill" aria-disabled={waiting} aria-describedby="next-camera"
              onClick={() => { if (!waiting) send({ type: 'startSkill' }) }}>{t.cameraResume}</button>
          : <button type="button" className={'action retry-camera ' + (preferCamera ? 'primary' : 'secondary')} aria-describedby="next-camera"
              onClick={() => send({ type: 'retryCamera' })}>{t.turnCameraOn}</button>}
        <button type="button" className={'action ' + (preferCamera ? 'secondary' : 'primary') +
            (camera ? ' start-timed' : ' start-skill')} onClick={() => {
          if (camera) send({ type: 'cameraOff' })
          send({ type: 'startSkill' })
        }}>{t.timerResume}</button>
      </div>
      {leave}
    </div>
  </div>
}

export function PlanReview({ t, routine }: { t: Copy, routine: readonly Skill[] }) {
  return <div className="plan-review">
    <ol>
      {routine.map((skill, i) => <li key={skill}>
        <span aria-hidden="true">{i + 1}</span><strong>{t[skillInfo[skill].label]}</strong>
      </li>)}
    </ol>
    <p className="detail">{t.movementTime}</p>
    <p className="detail">{t.guardNote}</p>
  </div>
}

function MotionSteps({ t }: { t: Copy }) {
  return <ol className="feet-steps">
    {seatedMoves.map(move => <li key={move}>
      <SeatedMotion movement={move} /><span>{t[move]}</span>
    </li>)}
  </ol>
}

export function FeetAndHands({ t, session, send, repeat }: Props) {
  const { phase, seatedStep, paused } = session
  const help = <Safety t={t} send={send} />
  const stop = <button className="action secondary stop-feet" onClick={() => send({ type: 'restNow' })}>
    <Square aria-hidden="true" />{t.stop}
  </button>
  if (phase === 'seatedIntro') {
    return <div className="session-page feet-intro">
      <ActivityNav t={t} title={t.feetAndHands} description="feet-purpose" repeat={repeat} back={() => send({ type: 'coachBack' })} />
      <p id="feet-purpose" className="instruction">{t.footPurpose}</p>
      <MotionSteps t={t} />
      <p className="instruction" id="feet-setup">{t.footSetup}</p>
      <button type="button" aria-describedby="feet-setup" className="action primary start-feet" onClick={() => send({ type: 'startSeated' })}>
        <Play aria-hidden="true" />{t.startIfWell}
      </button>
      {help}
    </div>
  }
  if (seatedStep) {
    const { movement, elapsed } = seatedStep
    const check = phase === 'seatedCheck'
    const next = nextSeatedMove(seatedStep)
    const PauseIcon = paused ? Play : Pause
    return <div className={'activity feet-session feet-step' + (check ? ' feet-check' : '')} data-movement={movement}>
      <div className="review-kicker">
        <span>{t.stepWord} {seatedMoves.indexOf(movement) + 1} / {seatedMoves.length}</span>
        {check ? repeat && <Repeat label={t.repeat} onClick={repeat} />
          : <span className="clock" role="timer">{clockText(remainingSeconds(SEATED_STEP_MS, elapsed))}</span>}
      </div>
      <div className="step-subject">
        {check ? <>
          <CircleCheck className="feet-symbol" aria-hidden="true" />
          <h1 tabIndex={-1} aria-describedby="feet-rest">{t.feetOkay}</h1>
          <p className="instruction" id="feet-rest">{t.seatedRest}</p>
          {next && <p className="detail">{t.nextWord} · {t[next]}</p>}
        </> : <>
          <h1 tabIndex={-1} aria-live="polite" aria-describedby="step-instruction">{paused ? t.paused : t[movement]}</h1>
          <div className="move-illustration">
            {paused ? <Pause className="feet-symbol" aria-hidden="true" /> : <SeatedMotion movement={movement} animate />}
          </div>
        </>}
      </div>
      {/* Continue replaces the instruction, above the stable Stop and Help rows. */}
      <div className="step-directions">
        {check ? <button type="button" className="action primary continue-feet" onClick={() => send({ type: 'seatedOkay' })}>
          {next ? t.continueWell : t.finishWell}
        </button> : <p id="step-instruction" className="instruction">{paused ? t.seatedRest : t[seatedCue[movement]]}</p>}
      </div>
      <div className="action-row">
        {!check && <button className="action primary" onClick={() => send({ type: paused ? 'resume' : 'pause' })}>
          <PauseIcon aria-hidden="true" />{paused ? t.resume : t.pause}
        </button>}
        {stop}
      </div>
      {help}
    </div>
  }
  return <div className="activity feet-session feet-done">
    {repeat && <Repeat label={t.repeat} onClick={repeat} />}
    <h1 tabIndex={-1} aria-describedby="feet-end">{t.seatedRest}</h1>
    <p id="feet-end" className="instruction">{t.stayIfUnsteady}</p>
    <button className="action primary" onClick={() => send({ type: 'home' })}><House aria-hidden="true" />{t.done}</button>
    {help}
  </div>
}
