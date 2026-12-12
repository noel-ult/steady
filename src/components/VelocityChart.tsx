import { DEMO_THRESHOLD } from '../session/pacing'
import type { MotionSample } from '../vision/angles'

interface Props {
  samples: MotionSample[]
  label: string
  thresholdVisible: boolean
}

export function VelocityChart({ samples, label, thresholdVisible }: Props) {
  const max = Math.ceil(Math.max(60, ...samples.map(s => s.filteredSpeedDps)) / 20) * 20
  const lastTime = samples.at(-1)?.timestampMs ?? 0
  const x = (time: number) => 36 + (10_000 + time - lastTime) / 10_000 * 352
  const y = (speed: number) => 111 - 100 * speed / max
  const path = samples.map((sample, i) => [i === 0 ? 'M' : 'L', x(sample.timestampMs).toFixed(1), y(sample.filteredSpeedDps).toFixed(1)].join(' ')).join(' ')
  return (
    <figure className="speed-chart">
      <svg viewBox="0 0 400 128" aria-hidden="true">
        {[0, 1, 2, 3, 4].map(i => {
          const value = max * i / 4
          return <g key={value}>
            <text x="29" y={y(value) + 5} textAnchor="end" fontSize="14" fill="currentColor">{value}</text>
            <path d={'M36 ' + y(value) + ' H388'} stroke="#c6d4dc" />
          </g>
        })}
        {Array.from({length: 11}, (_, i) => <path key={i} d={'M' + (36 + 35.2 * i) + ' 11 V111'} stroke="#dbe3e8" />)}
        {thresholdVisible && <path d={'M36 ' + y(DEMO_THRESHOLD) + ' H388'} stroke="#81233d" strokeWidth="2" strokeDasharray="4 5" />}
        {path && <path d={path} stroke="#00565a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  )
}
