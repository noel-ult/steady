import { useEffect, useState, type ReactNode } from 'react'
import { Leaf, Sun } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import type { ShiftGuide } from '../session/shiftGuide'

const stages = ['exampleSunEyes', 'exampleSunHead', 'exampleLeafEyes', 'exampleLeafHead'] as const
const starts = [0, 3500, 6400, 9400]

export function useExampleStep(start?: number) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (start === undefined) return
    const timers = starts.map((at, step) => window.setTimeout(
      () => setIndex(step), Math.max(0, start + at - performance.now()),
    ))
    return () => timers.forEach(id => window.clearTimeout(id))
  }, [start])
  return stages[index]
}

export function ShiftTargets({ t, cue, children }: {
  t: Copy
  cue?: ShiftGuide['cue'] | typeof stages[number]
  children?: ReactNode
}) {
  const active = cue?.toLowerCase()
  return <div className="shift-targets" aria-hidden="true">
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
