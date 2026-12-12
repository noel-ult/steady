import { useEffect, useRef, useState } from 'react'
import type { Copy } from '../accessibility/translations'
import type { Journal } from '../family/journal'
import { coveragePercent } from '../family/summary'
import { clockText } from '../session/clock'

interface Props {
  t: Copy
  home: boolean
  hasReport: boolean
  log: Journal
  logFailed: boolean
  clearLog: () => void
}

export function PracticeLog({ t, home, hasReport, log, logFailed, clearLog }: Props) {
  const [confirm, setConfirm] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { setConfirm(false) }, [log, home])

  return (
    <section className="practice-log">
      <h3 ref={heading} tabIndex={-1}>{t.lastWeek}</h3>
      {log.days.length ? <>
        {log.baseline !== null && <p>{t.baseline} · {log.baseline.toFixed(1)} °/s</p>}
        {log.days.map(day => (
          <div className="day-record" key={day.day}>
            <time dateTime={day.day}>{t.weekdays[new Date(day.day + 'T12:00').getDay()]} · {day.day}</time>
            <dl>
              <div><dt>{t.sessions}</dt><dd>{day.sessions}</dd></div>
              <div><dt>{t.practiceLength}</dt><dd>{clockText(Math.round(day.seconds))}</dd></div>
              <div><dt>{t.coverage}</dt><dd>{coveragePercent(day.seconds, day.trackedSeconds)}%</dd></div>
              <div><dt>{t.reductions}</dt><dd>{day.reductions}</dd></div>
            </dl>
          </div>
        ))}
      </> : <p>{t.noPractice}</p>}
      <p className="panel-note">{t.journalNote}</p>
      {logFailed && <p role="status" className="text-berry">{t.journalError}</p>}
      {home && (hasReport || log.days.length > 0) && (confirm ? <>
        <button type="button" className="action urgent" onClick={() => {
          clearLog()
          setConfirm(false)
          heading.current?.focus()
        }}>{t.confirmHistory}</button>
        <button type="button" className="action secondary" onClick={() => setConfirm(false)}>{t.cancel}</button>
      </> : <button type="button" className="action secondary" onClick={() => setConfirm(true)}>{t.clearHistory}</button>)}
    </section>
  )
}
