import { useEffect, useState, type ReactNode } from 'react'
import { Leaf, Sun } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import type { ShiftGuide } from '../session/shiftGuide'

const stages = ['exampleSunEyes', 'exampleSunHead', 'exampleLeafEyes', 'exampleLeafHead'] as const
const starts = [0, 3500, 6400, 9400]

export function useExampleStep(start?: number) {
  const [current, setCurrent] = useState({ start, step: 0 })
  useEffect(() => {
    if (start === undefined) return
    const timers = starts.map((at, step) => window.setTimeout(
      () => setCurrent({ start, step }), Math.max(0, start + at - performance.now()),
    ))
    return () => timers.forEach(id => window.clearTimeout(id))
  }, [start])
  // After switching axes, never flash the previous lesson's last target.
  return stages[current.start === start ? current.step : 0]
}

export function ShiftTargets({ t, cue, children, vertical = false }: {
  t: Copy
  vertical?: boolean
  cue?: ShiftGuide['cue'] | typeof stages[number]
  children?: ReactNode
}) {
  const active = cue?.toLowerCase()
  return <div className={'shift-targets' + (vertical ? ' stacked-targets' : '')} aria-hidden="true">
    {(['sun', 'leaf'] as const).map(name => {
      const Icon = name === 'sun' ? Sun : Leaf
      return <div className={'picture ' + name} key={name} data-active={!!active?.includes(name)}>
        <div><Icon strokeWidth={2.3} /></div>
        <span>{t[name]}</span>
      </div>
    })}
    {children}
  </div>
}
