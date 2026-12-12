import { useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowLeftRight, ArrowUpDown, Download, Leaf, MoveDiagonal, Printer, Sun } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { UnwellButton } from '../components/UnwellButton'
import { isShiftRound, routineCounts, type MovementReport as PracticeReport } from '../session/movementReport'
import { skillInfo, type Skill } from '../session/routine'
import { axes, coverageText, hasVisibleSpan, reportCsv, reportData, seconds, widestAxis, type ReportData } from '../session/reportValues'
import type { ExampleResult } from '../session/trackedExample'
import type { ShiftObservations } from '../session/shiftObservations'
import { clockText } from '../session/clock'

function download(data: ReportData) {
  const url = URL.createObjectURL(new Blob([reportCsv(data)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = data.practice ? 'steady-movement.csv' : data.example ? 'steady-simulated-model.csv' : 'steady-simulated.csv'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

function metric(value?: number | null, unit = '°/s') {
  if (value == null) return '—'
  const reading = value > 1e-6 && value < .05 ? '<0.1' : value.toFixed(1)
  return reading + ' ' + unit
}

function Reading({ label, children }: { label: string, children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>
}

function roundLabel(t: Copy, index: number, skill?: Skill) {
  const round = t.round + ' ' + (index + 1)
  return skill ? round + ' · ' + t[skillInfo[skill].label] : round
}

function PromptReadings({ t, values }: { t: Copy, values: ShiftObservations }) {
  return <dl>
    {(['sun', 'leaf'] as const).map(key => {
      const item = values[key]
      const Icon = key === 'sun' ? Sun : Leaf
      return <div key={key} className={key}>
        <dt><Icon aria-hidden="true" />{key === 'sun' ? t.sunPrompt : t.leafPrompt}</dt>
        <dd>{t[item.state]}{item.state === 'seen' && item.displacementDeg !== undefined &&
          <strong> · {metric(item.displacementDeg, '°')}</strong>}</dd>
      </div>
    })}
  </dl>
}

function PromptSummary({ t, data }: { t: Copy, data: ReportData }) {
  const { practice, example } = data
  const rounds = practice?.rounds.filter(r => isShiftRound(practice, r))
  if (!example && !rounds?.some(r => r.observations && r.stats.observedMs > 0)) return null
  return <section className="prompt-summary">
    <h2>{t.shiftResults}</h2>
    {example && <PromptReadings t={t} values={example.observations} />}
    {rounds?.map(r => <div className="prompt-line" key={r.index}>
      <h3>{roundLabel(t, r.index, r.skill)}</h3>
      {r.source === 'timer' ? <p>{t.timedStatus}</p>
        : !r.observations || !r.stats.observedMs ? <p>{t.reportNoData}</p>
          : <PromptReadings t={t} values={r.observations} />}
    </div>)}
    <p className="fine">{t.shiftHint}</p>
  </section>
}

function MotionDetails({ t, data }: { t: Copy, data: ReportData }) {
  const { stats } = data
  const labels = { yaw: t.reportYaw, pitch: t.reportPitch, roll: t.reportRoll }
  const icons = { yaw: ArrowLeftRight, pitch: ArrowUpDown, roll: MoveDiagonal }
  const widest = widestAxis(stats)
  const visibleSpan = hasVisibleSpan(stats)
  const observation = { yaw: t.widestYaw, pitch: t.widestPitch, roll: t.widestRoll }
  const max = Math.max(...axes.map(axis => stats[axis]?.span ?? 0))
  return <>
    <section className="report-motion">
      <h2>{data.practice ? t.reportAxis : t.sampleAxis}</h2>
      {widest && <p className="finding">{observation[widest]}</p>}
      {!visibleSpan && <p className="finding">{t.smallChanges}</p>}
      <div className="report-axes">
        {axes.map(axis => {
          const Icon = icons[axis]
          const reading = stats[axis]
          return <div key={axis} className={'axis-reading ' + axis}>
            <h3><Icon aria-hidden="true" />{labels[axis]}</h3>
            {visibleSpan && <div className="span-scale" aria-hidden="true">
              <span style={{ width: (reading && max ? reading.span / max * 100 : 0) + '%' }} />
            </div>}
            <dl>
              <Reading label={t.reportSpan}>{metric(reading?.span, '°')}</Reading>
              <Reading label={t.reportRate}>{metric(reading?.meanSpeed)}</Reading>
            </dl>
          </div>
        })}
      </div>
      {visibleSpan && <p className="fine">{t.spanHint}</p>}
    </section>
    <section>
      <h2>{t.reportMotion}</h2>
      <dl className="report-grid speed-figures">
        <Reading label={t.reportMean}>{metric(stats.meanSpeed)}</Reading>
        <Reading label={t.reportPeak}>{metric(stats.peakSpeed)}</Reading>
        <Reading label={t.reportRotation}>{metric(stats.mean3dSpeed)}</Reading>
        <Reading label={t.reportSpread}>{metric(stats.meanSpread, '°')}</Reading>
      </dl>
      <p className="fine">{t.speedHint}</p>
    </section>
  </>
}

function Rounds({ t, practice }: { t: Copy, practice: PracticeReport }) {
  const labels = { yaw: t.reportYaw, pitch: t.reportPitch, roll: t.reportRoll }
  return <section className="rounds-section">
    <h2>{t.reportRounds}</h2>
    <ol className="report-rounds">
      {practice.rounds.map(round => {
        const { index, skill, focusMs, stats, cycles, source, earlyRest, slowerCueCount } = round
        return <li key={index}>
          <h3>{roundLabel(t, index, skill)} · {source === 'timer' ? t.timedStatus : source === 'mixed' ? t.reportMixed : t.camera}
            {earlyRest && ' · ' + t.earlyRest}</h3>
          <dl>
            {source !== 'timer' ? <>
              <Reading label={t.reportTrackingTime}>{seconds(stats.observedMs)} / {seconds(focusMs)} s</Reading>
              <Reading label={isShiftRound(practice, round) ? t.shiftsSeen : t.turnsSeen}>
                {stats.observedMs > 0 ? cycles : '—'}
              </Reading>
              <Reading label={t.reportMean}>{metric(stats.meanSpeed)}</Reading>
              <Reading label={t.reportPeak}>{metric(stats.peakSpeed)}</Reading>
              {axes.map(key => <Reading key={key} label={labels[key]}>{metric(stats[key]?.span, '°')}</Reading>)}
              <Reading label={t.slowerCount}>{slowerCueCount}</Reading>
            </> : <Reading label={t.reportFocus}>{seconds(focusMs)} s</Reading>}
          </dl>
        </li>
      })}
    </ol>
  </section>
}

interface Props {
  t: Copy
  practice?: PracticeReport
  example?: ExampleResult
  clearRounds?: number
  pairs?: number
  fromFamily: boolean
  back: () => void
  unwell: () => void
}

export function MovementReport({ t, practice, example, clearRounds, pairs, fromFamily, back, unwell }: Props) {
  const [data] = useState(() => reportData(practice, example))
  const { stats, focusMs } = data
  const measured = stats.observedMs > 0
  const summary = practice?.summary
  const counts = practice?.routine ? routineCounts(practice) : undefined
  const activity = practice?.routine ? t.routineTitle
    : practice?.twoTargets ? t.twoTargets + ' · ' + t.shiftTitle
    : t.oneTarget + ' · ' + (practice?.axis === 'vertical' ? t.upDown : t.sideToSide)
  const outcome = summary?.outcome === 'unwell' ? t.interrupted : summary ? t[summary.outcome] : t.simulated
  const backLabel = fromFamily ? t.reportFamily : t.reportEnd
  const missing = Math.max(0, focusMs - stats.observedMs)
  return <article aria-labelledby="report-title" className="session-report"
    data-detailed={measured && !!practice} data-routine={practice?.routine}>
    <div className="report-nav">
      <button type="button" className="tool square" aria-label={backLabel} onClick={back}>
        <ArrowLeft aria-hidden="true" />
      </button>
      <UnwellButton onClick={unwell} label={t.unwell} />
    </div>
    <header className="report-intro">
      <p className="report-kicker"><span lang="en">Steady</span> · {outcome}</p>
      <h1 tabIndex={-1} id="report-title">{practice ? t.reportTitle : example ? t.modelReport : t.reportSample}</h1>
      <p>{practice ? activity : example ? t.modelData : t.sampleNote}</p>
    </header>
    <div className="report-overview">
      <dl className="report-grid">
        {summary && <Reading label={t.reportTime}>{clockText(summary.activeSeconds)}</Reading>}
        <Reading label={example ? t.modelFocus : t.reportFocus}>{seconds(focusMs)} s</Reading>
        {(measured || practice?.cameraUsed) && <>
          <Reading label={example ? t.modelCoverage : t.reportCoverage}>{coverageText(stats.observedMs, focusMs)}</Reading>
          {example && <Reading label={t.shiftsSeen}>{example.shifts}</Reading>}
          {summary && measured && !counts &&
            <Reading label={practice?.twoTargets ? t.shiftsSeen : t.turnsSeen}>{summary.cycles ?? '—'}</Reading>}
          {counts?.returns !== undefined && <Reading label={t.turnsSeen}>{counts.returns}</Reading>}
          {counts?.shifts !== undefined && <Reading label={t.shiftsSeen}>{counts.shifts}</Reading>}
          {!practice && <Reading label={t.reportSamples}>{stats.samples}</Reading>}
        </>}
        {practice && !practice.routine && !practice.twoTargets && measured && pairs !== undefined &&
          <Reading label={t.reportPairs}>{pairs}</Reading>}
      </dl>
      {practice && clearRounds !== undefined && <p className="check-answers">
        <span>{t.clearRounds}</span> <strong>{clearRounds}</strong>
      </p>}
      {counts?.returns !== undefined && counts.shifts !== undefined && <p>{t.reportCountHint}</p>}
      {practice?.source === 'mixed' && <p>{t.mixedNote}</p>}
      <p>{example ? t.modelLimit : measured ? t.reportLimit : practice?.cameraUsed ? t.reportNoData : t.reportNoCamera}</p>
    </div>
    <PromptSummary t={t} data={data} />
    {measured && <MotionDetails t={t} data={data} />}
    {practice && <div className="report-detail">
      <div className="print-context" aria-hidden="true"><span lang="en">Steady</span> · {activity} · {outcome}</div>
      <Rounds t={t} practice={practice} />
    </div>}
    {(!practice || practice.cameraUsed) && <section className="report-quality">
      <h2>{example ? t.modelReadings : t.reportQuality}</h2>
      <dl className="report-grid">
        <Reading label={t.reportObserved}>{seconds(stats.observedMs)} s</Reading>
        <Reading label={t.reportMissing}>{seconds(missing)} s</Reading>
        {practice && <>
          <Reading label={t.reportSamples}>{stats.samples}</Reading>
          <Reading label={t.reportGaps}>{practice.losses}</Reading>
          {practice.poseBreaks > 0 && <Reading label={t.reportBreaks}>{practice.poseBreaks}</Reading>}
          <Reading label={t.reportPauses}>{practice.pauses}</Reading>
          <Reading label={t.slowerCount}>{practice.summary.slowerCueCount}</Reading>
          <Reading label={t.reportEarly}>{practice.earlyRests}</Reading>
        </>}
      </dl>
      {!!practice?.poseBreaks && <p className="fine">{t.breakNote}</p>}
      <p className="fine">{example ? t.modelTimes : t.reportCoverageNote} {t.reportUnits}</p>
    </section>}
    {practice && !practice.cameraUsed && <dl className="report-grid">
      <Reading label={t.reportPauses}>{practice.pauses}</Reading>
    </dl>}
    <footer>
      <div className="report-actions">
        {typeof window.print === 'function' && <button className="action primary" type="button" onClick={() => window.print()}>
          <Printer aria-hidden="true" />{t.reportPrint}
        </button>}
        <button type="button" className="action secondary" onClick={() => download(data)}>
          <Download aria-hidden="true" />{t.reportCsv}
        </button>
      </div>
      <p className="fine">{t.reportPrivacy}</p>
      <button className="back-from-report" onClick={back}><ArrowLeft aria-hidden="true" />{backLabel}</button>
    </footer>
  </article>
}
