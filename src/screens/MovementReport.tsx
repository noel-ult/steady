import { useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowLeftRight, ArrowUpDown, Download, MoveDiagonal, Printer } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { UnwellButton } from '../components/UnwellButton'
import type { MovementReport as PracticeReport } from '../session/movementReport'
import { axes, coverageText, reportCsv, reportData, seconds, widestAxis, type ReportData } from '../session/reportValues'
import { clockText } from '../session/clock'

function download(data: ReportData) {
  const url = URL.createObjectURL(new Blob([reportCsv(data)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = data.practice ? 'steady-movement.csv' : 'steady-simulated.csv'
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

function MotionDetails({ t, data }: { t: Copy, data: ReportData }) {
  const { stats } = data
  const labels = { yaw: t.reportYaw, pitch: t.reportPitch, roll: t.reportRoll }
  const icons = { yaw: ArrowLeftRight, pitch: ArrowUpDown, roll: MoveDiagonal }
  const widest = widestAxis(stats)
  const observation = { yaw: t.widestYaw, pitch: t.widestPitch, roll: t.widestRoll }
  const max = Math.max(...axes.map(axis => stats[axis]?.span ?? 0))
  return <>
    <section className="report-motion">
      <h2>{data.practice ? t.reportAxis : t.sampleAxis}</h2>
      {widest && <p className="finding">{observation[widest]}</p>}
      <div className="report-axes">
        {axes.map(axis => {
          const Icon = icons[axis]
          const reading = stats[axis]
          return <div key={axis} className={'axis-reading ' + axis}>
            <h3><Icon aria-hidden="true" />{labels[axis]}</h3>
            <div className="span-scale" aria-hidden="true">
              <span style={{ width: (reading && max ? reading.span / max * 100 : 0) + '%' }} />
            </div>
            <dl>
              <Reading label={t.reportSpan}>{metric(reading?.span, '°')}</Reading>
              <Reading label={t.reportRate}>{metric(reading?.meanSpeed)}</Reading>
            </dl>
          </div>
        })}
      </div>
      <p className="fine">{t.spanHint}</p>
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
  const camera = practice.cameraUsed
  const labels = { yaw: t.reportYaw, pitch: t.reportPitch, roll: t.reportRoll }
  return <section className="rounds-section">
    <h2>{t.reportRounds}</h2>
    <ol className="report-rounds">
      {practice.rounds.map(({ index, focusMs, stats, cycles, earlyRest, slowerCueCount }) =>
        <li key={index}>
          <h3>{t.round} {index + 1}{earlyRest && ' · ' + t.earlyRest}</h3>
          <dl>
            {camera ? <>
              <Reading label={t.reportTrackingTime}>{seconds(stats.observedMs)} / {seconds(focusMs)} s</Reading>
              <Reading label={practice.twoTargets ? t.shiftsSeen : t.turnsSeen}>{stats.observedMs > 0 ? cycles : '—'}</Reading>
              <Reading label={t.reportMean}>{metric(stats.meanSpeed)}</Reading>
              <Reading label={t.reportPeak}>{metric(stats.peakSpeed)}</Reading>
              {axes.map(key => <Reading key={key} label={labels[key]}>{metric(stats[key]?.span, '°')}</Reading>)}
              <Reading label={t.slowerCount}>{slowerCueCount}</Reading>
            </> : <Reading label={t.reportFocus}>{seconds(focusMs)} s</Reading>}
          </dl>
        </li>,
      )}
    </ol>
  </section>
}

interface Props {
  t: Copy
  practice?: PracticeReport
  clearRounds?: number
  pairs?: number
  fromFamily: boolean
  back: () => void
  unwell: () => void
}

export function MovementReport({ t, practice, clearRounds, pairs, fromFamily, back, unwell }: Props) {
  const [data] = useState(() => reportData(practice))
  const { stats, focusMs } = data
  const measured = stats.observedMs > 0
  const summary = practice?.summary
  const count = practice?.twoTargets ? t.shiftsSeen : t.turnsSeen
  const activity = practice?.twoTargets ? t.twoTargets + ' · ' + t.shiftTitle
    : t.oneTarget + ' · ' + (practice?.axis === 'vertical' ? t.upDown : t.sideToSide)
  const outcome = summary?.outcome === 'unwell' ? t.interrupted : summary ? t[summary.outcome] : t.simulated
  const backLabel = fromFamily ? t.reportFamily : t.reportEnd
  const missing = Math.max(0, focusMs - stats.observedMs)
  return <article aria-labelledby="report-title" className="session-report"
    data-detailed={measured && !!practice}>
    <div className="report-nav">
      <button type="button" className="tool square" aria-label={backLabel} onClick={back}>
        <ArrowLeft aria-hidden="true" />
      </button>
      <UnwellButton onClick={unwell} label={t.unwell} />
    </div>
    <header className="report-intro">
      <p className="report-kicker"><span lang="en">Steady</span> · {outcome}</p>
      <h1 tabIndex={-1} id="report-title">{practice ? t.reportTitle : t.reportSample}</h1>
      <p>{practice ? activity : t.sampleNote}</p>
    </header>
    <div className="report-overview">
      <dl className="report-grid">
        {summary && <Reading label={t.reportTime}>{clockText(summary.activeSeconds)}</Reading>}
        <Reading label={t.reportFocus}>{seconds(focusMs)} s</Reading>
        {(measured || practice?.cameraUsed) && <>
          <Reading label={t.reportCoverage}>{coverageText(stats.observedMs, focusMs)}</Reading>
          {summary && measured && <Reading label={count}>{summary.cycles ?? '—'}</Reading>}
          {!practice && <Reading label={t.reportSamples}>{stats.samples}</Reading>}
        </>}
        {practice && !practice.twoTargets && measured && pairs !== undefined &&
          <Reading label={t.reportPairs}>{pairs}</Reading>}
      </dl>
      {practice && clearRounds !== undefined && <p className="check-answers">
        <span>{t.clearRounds}</span> <strong>{clearRounds}</strong>
      </p>}
      <p>{measured ? t.reportLimit : practice?.cameraUsed ? t.reportNoData : t.reportNoCamera}</p>
    </div>
    {measured && <MotionDetails t={t} data={data} />}
    {practice && <div className="report-detail">
      <div className="print-context" aria-hidden="true"><span lang="en">Steady</span> · {activity} · {outcome}</div>
      <Rounds t={t} practice={practice} />
    </div>}
    {(!practice || practice.cameraUsed) && <section className="report-quality">
      <h2>{t.reportQuality}</h2>
      <dl className="report-grid">
        <Reading label={t.reportObserved}>{seconds(stats.observedMs)} s</Reading>
        <Reading label={t.reportMissing}>{seconds(missing)} s</Reading>
        {practice && <>
          <Reading label={t.reportSamples}>{stats.samples}</Reading>
          <Reading label={t.reportGaps}>{practice.losses}</Reading>
          <Reading label={t.reportPauses}>{practice.pauses}</Reading>
          <Reading label={t.slowerCount}>{practice.summary.slowerCueCount}</Reading>
          <Reading label={t.reportEarly}>{practice.earlyRests}</Reading>
        </>}
      </dl>
      <p className="fine">{t.reportCoverageNote} {t.reportUnits}</p>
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
