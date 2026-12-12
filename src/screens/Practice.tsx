import { useState, useSyncExternalStore } from 'react'
import type { MotionHistory } from '../family/summary'
import { ArrowLeft, ArrowLeftRight, ArrowUpDown, Check, CircleCheck, Eye, EyeOff, FileChartColumn, Leaf, Pause, Play, ScanFace } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { VisualAnchor } from '../components/VisualAnchor'
import { PracticeMesh } from '../components/PracticeMesh'
import { ShiftTargets } from '../components/ShiftTargets'
import { UnwellButton } from '../components/UnwellButton'
import { SessionControls } from '../components/SessionControls'
import { Switch } from '../components/Switch'
import { Repeat } from '../components/Repeat'
import { CameraHint, Coach, Mirror } from './Coach'
import { BLOCK_MS, clockText, remainingSeconds } from '../session/clock'
import { practiceDuration, skillInfo } from '../session/routine'
import { shiftInstruction } from '../session/shiftGuide'
import { ExerciseMenu, SelectRoutine, NextSkill, FeetAndHands, PlanReview } from './SeatedExercises'
import type { routineCounts } from '../session/movementReport'
import { cameraStandby, slowerVisible, type Session, type Intent } from '../session/machine'

// Subscribe within the decorative layer so changes do not repaint the letter.
function PeripheralLeaves({ history }: { history: MotionHistory }) {
  const reading = useSyncExternalStore(history.subscribe, history.getBackground)
  const opacity = reading?.opacity ?? 0
  return (
    <div className="leaves" aria-hidden="true" style={{ opacity }} data-moving={opacity > 0}>
      <i /><i /><i /><i />
    </div>
  )
}

export function Practice({ t, session, send, repeat, history, reducedMotion, familyOpen, openReport, measured, totals }: {
  history: MotionHistory, reducedMotion: boolean, familyOpen?: boolean
  t: Copy, session: Session, send: (event: Intent) => void, repeat?: () => void
  openReport?: () => void, measured: boolean
  totals?: ReturnType<typeof routineCounts>
}) {
  // Keep the user's choice across pauses, tracking gaps and round check-ins.
  const [hidden, setHidden] = useState(false)
  const { phase, elapsedMs, tracking, paused, issue } = session
  const props = { t, session, send, repeat }
  if (phase === 'activities') return <ExerciseMenu {...props} />
  if (phase === 'selectRoutine') return <SelectRoutine {...props} />
  if (phase === 'nextSkill' || phase === 'cameraConnect') return <NextSkill {...props} />
  if (phase === 'seatedIntro' || phase === 'seatedMove' || phase === 'seatedCheck' || phase === 'seatedDone')
    return <FeetAndHands {...props} />
  const vertical = session.axis === 'vertical'
  const { turn, twoTargets, shift, routine } = session
  const total = practiceDuration(routine)
  const rounds = total / BLOCK_MS
  const blurText = twoTargets ? t.pictureBlur : t.blurRest
  const countLabel = twoTargets ? t.shiftsSeen : t.turnsSeen
  const title = twoTargets ? vertical ? t.highAndLow : t.shiftReady : t.ready
  const first = vertical ? t.downFirst : t.sideFirst
  const other = vertical ? t.upNext : t.sideNext
  const directions = twoTargets ? [t.sunEyes, t[shiftInstruction('sunHead', session.axis)], t.leafEyes,
    t[shiftInstruction('leafHead', session.axis)], t.shiftObserved, t.restStill]
    : [first, other, t.gentlePace, t.returnPrompt, t.turnAgain, t.continueTurns,
    t.frontPrompt, t.backAtCentre, t.restStill]
  const cue = session.secondCue ?? turn?.cue
  const holding = (tracking === 'lost' && !shift) || turn?.cue === 'restHead' || shift?.cue === 'restHead'
  const movementLabel = holding ? t.restStill
    : shift ? shift.stage === 'seen' ? t.shiftObserved : t[shiftInstruction(shift.cue, session.axis)]
    : cue === 'comfortablePace' ? t.gentlePace
    : turn?.stage === 'away' ? t.returnPrompt
    : turn?.responded ? t.backAtCentre
    : cue === 'bothWays' ? t.continueTurns
    : cue === 'otherWay' ? t.turnAgain
    : turn?.stage === 'alternate' ? t.backAtCentre
    : cue === 'findCentre' ? t.frontPrompt
    : session.secondCue ? other : first
  const Direction = shift ? shift.cue.endsWith('Eyes') ? Eye : shift.stage === 'seen' ? Check : ScanFace
    : turn?.stage === 'away' || turn?.responded || cue === 'findCentre'
    ? ScanFace : vertical ? ArrowUpDown : ArrowLeftRight
  const round = Math.min(rounds, Math.floor(elapsedMs / BLOCK_MS) + 1)
  const roundCount = session.cycles - (session.roundStart?.cycles ?? 0)
  const count = (n: number) => (
    <span className="motion-count">{countLabel} <strong>{n}</strong></span>
  )
  function report(n: number, pairs = session.pairs) {
    return <div className="movement-report">
      {n > 0 && <div className="motion-totals">
        {count(n)}
        {!twoTargets && <span className="pair-count">{t.pairLabel} <strong>{pairs}</strong></span>}
      </div>}
      <p className="detail">{twoTargets ? n > 0 ? t.shiftNote : t.shiftMissing : n > 0 ? t.pairNote : t.unconfirmed}</p>
    </div>
  }
  const help = <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
  if (phase === 'welcome' || phase === 'pattern' || phase === 'advice' || phase === 'example' ||
      phase === 'target' || phase === 'planFirst') {
    return <Coach {...{ t, session, send, repeat, history, reducedMotion }} />
  }
  if (phase === 'prepare') {
    const pending = tracking === 'loading' || tracking === 'lost'
    const hint = tracking === 'lost' ? t.lost : pending ? t.waiting : issue ? t[issue] + ' ' + t.timed
      : tracking === 'live' ? t.camera + ' · ' + t.live : t.privacy
    return (
      <div className={'activity prepare' + (routine ? ' routine-prepare' : '')}>
        <div className="practice-nav">
          <button className="tool square" aria-label={t.back} onClick={() => send({ type: 'coachBack' })}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <h1 tabIndex={-1}>{routine ? t.routineTitle : title}</h1>
          {repeat && <Repeat label={t.repeat} onClick={repeat} />}
        </div>
        <div className="setup-instruction">
          <Mirror t={t} history={history} enabled={session.camera && !reducedMotion}
            live={tracking === 'live' && !reducedMotion} />
          <p className="detail">{t.prepare}</p>
        </div>
        {routine ? <PlanReview t={t} routine={routine} /> :
        twoTargets ? <div className="move-select"><p className="instruction">{t.shiftGuide}</p>
          <p className="detail">{t.shiftNote}</p></div> :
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
        </div>}
        <div className="camera-choice">
          <Switch label={t.guidance} checked={session.camera} onToggle={() => send({ type: 'camera' })} describedBy="camera-help" />
          <CameraHint t={t}>{hint}</CameraHint>
        </div>
        <div className="action-stack">
          <button className="action primary" disabled={!session.axis} onClick={() => send({ type: 'start' })}>
            <span className="start-copy" data-size={t.timedStart}>
              <span><Play fill="currentColor" aria-hidden="true" />{pending ? t.timedStart : t.start}</span>
            </span>
          </button>
          {help}
        </div>
      </div>
    )
  }
  if (phase === 'clarity') {
    const hint = elapsedMs >= total ? t.finalCheck
      : routine ? session.camera ? t.cameraCheck : t.nextCheck
      : session.camera ? t.checkNext : t.clarityHint
    return (
      <div className="activity clarity-view">
        <div className="review-kicker">
          <span>{routine ? t[skillInfo[routine[(elapsedMs / BLOCK_MS) - 1]].label] : t.round} {elapsedMs / BLOCK_MS} / {rounds}</span>
          {repeat && <Repeat label={t.repeat} onClick={repeat} />}
        </div>
        <h1 tabIndex={-1}>{twoTargets ? t.bothClear : t.clarityTitle}</h1>
        <div id="round-hint"><p className="instruction">{t.asBefore}</p><p className="detail">{hint}</p></div>
        {measured && report(roundCount, session.pairs - (session.roundStart?.pairs ?? 0))}
        <div className="action-stack">
          <button className="action primary" aria-describedby="round-hint"
            onClick={() => send({ type: 'clear' })}>{t.clearComfortable}</button>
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
        <p className="instruction">{stopped ? routine ? t.routineRest : twoTargets ? t.shiftRest : t.restHint : t.takeTime}</p>
        {!session.demo && <div className="practice-summary">
          <dl>
            <div><dt>{t.sessionTime}</dt><dd>{clockText(Math.floor(elapsedMs / 1000))}</dd></div>
            <div><dt>{t.clearRounds}</dt><dd className="clear-count">{session.clearRounds}</dd></div>
          </dl>
          {session.last?.cycles !== undefined && (measured ? report(session.last.cycles) : <p className="detail">{t.reportNoData}</p>)}
          {routine && totals && <div className="motion-totals">
            {totals.returns !== undefined && <span>{t.turnsSeen} <strong>{totals.returns}</strong></span>}
            {totals.shifts !== undefined && <span>{t.shiftsSeen} <strong>{totals.shifts}</strong></span>}
          </div>}
          {openReport && <button className="action secondary open-report" type="button" onClick={openReport}>
            <FileChartColumn aria-hidden="true" />{t.viewReport}
          </button>}
        </div>}
        <div className="action-stack">
          <button className="action primary" onClick={() => send({ type: 'home' })}>{t.done}</button>
          {help}
        </div>
      </div>
    )
  }
  const canShowMotion = !paused && phase === 'focus' && tracking === 'live' && !reducedMotion
  const slower = slowerVisible(session)
  const feedback = cameraStandby(session) ? t.camera + ' · ' + t.paused
    : tracking === 'lost' ? (session.demo ? t.lost : t.faceLost)
    : tracking === 'timed' && issue ? session.demo ? t.demoError : holding ? t.lost : t.timed : ''
  const LeafIcon = session.leaves ? EyeOff : Leaf
  return (
    <div className={'activity practice-view' + (session.demo ? '' : ' guided') + (twoTargets ? ' dual' : '') + (twoTargets && vertical ? ' dual-vertical' : '')}
      data-skill={routine?.[round - 1]}
      data-shift-cue={shift?.cue} data-shift-stage={tracking === 'live' ? shift?.stage : undefined}
      data-turn-stage={tracking === 'live' ? turn?.stage : undefined}>
      <div className="practice-caption">
        {session.demo ? <span className="demo-label">{t.demoVideo}</span> :
          <span className="round-label">{routine ? t.exerciseWord : t.round} {round} / {rounds}</span>}
        <p className="clock" role="timer">{clockText(remainingSeconds(total, elapsedMs))}</p>
      </div>
      <h1 tabIndex={-1} aria-live="polite">
        {slower ? <span role="status" className="text-berry">{t.slower}</span>
          : paused ? t.paused : session.demo ? t.stayStill : phase !== 'focus' ? t.rest : title}
      </h1>
      {!session.demo && <div className="motion-axis">
        {directions.map(text => <span aria-hidden="true" key={text}>{text}</span>)}
        {!paused && phase === 'focus' && <p aria-live="polite">
          {cue !== 'comfortablePace' && !holding && <Direction strokeWidth={2.3} aria-hidden="true" />}
          <span>{movementLabel}</span>
        </p>}
      </div>}
      <div className={'anchor-slot' + (session.previewSlot ? ' with-preview' : '')}>
        {session.demo && canShowMotion && session.leaves && <PeripheralLeaves history={history} />}
        {!paused && phase === 'focus' && (twoTargets ? <ShiftTargets t={t} cue={shift?.cue} vertical={vertical} /> : <VisualAnchor />)}
        {session.previewSlot && canShowMotion && !familyOpen &&
          <PracticeMesh t={t} history={history} demo={session.demo} hidden={hidden} toggle={() => setHidden(value => !value)} />}
      </div>
      <div className="cue-slot">
        <div className="cue-reserve" aria-hidden="true">
          {!session.demo && <>
            {session.previewSlot && <div className="reading-size">
              <span className="count-size" data-size={countLabel + ' 999'} />
              <span className="feedback-size" data-size={t.faceLost} />
              <span className="feedback-size" data-size={t.timed} />
            </div>}
            <span className="action blur-action"><EyeOff />{blurText}</span>
          </>}
          {session.demo && (!reducedMotion || session.previewSlot) &&
            <span className="action leaf-size" data-size={t.showLeaves}><LeafIcon /></span>}
        </div>
        {session.demo && <span className="feedback-size" data-size={t.lost} aria-hidden="true" />}
        <div className="cue-display">
          {!session.demo && !paused && tracking === 'live' && phase === 'focus' && !holding && count(roundCount)}
          {!slower && !canShowMotion && <span role="status">{feedback}</span>}
          {!session.demo && !paused && phase === 'focus' &&
            <button type="button" className="action blur-action blur-rest" onClick={() => send({ type: 'blur' })}>
              <EyeOff aria-hidden="true" />{blurText}
            </button>}
          {session.demo && canShowMotion && <button type="button" className="action leaf-control"
            onClick={() => send({ type: 'leaves' })}>
            <LeafIcon aria-hidden="true" /> {session.leaves ? t.hideLeaves : t.showLeaves}
          </button>}
        </div>
      </div>
      <SessionControls t={t} send={send} paused={paused} />
    </div>
  )
}
