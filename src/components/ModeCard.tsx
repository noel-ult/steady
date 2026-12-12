import { Armchair, ChevronRight, Eye, HandHeart } from 'lucide-react'
import type { Mode } from '../types'

type Choice = Exclude<Mode, 'home'>
const icons = { practice: Eye, unwell: HandHeart, standing: Armchair }
type Props = {
  mode: Choice
  label: string
  description: string
  choose: (choice: Choice) => void
}

export function ModeCard({ mode, label, description, choose }: Props) {
  const Icon = icons[mode]
  return (
    <button type="button" onClick={() => choose(mode)} className={'mode-card ' + mode}>
      <span className="mode-icon" aria-hidden="true"><Icon strokeWidth={1.65} /></span>
      <span className="mode-label">
        <span className="mode-title">{label}</span>
        <span className="mode-subtitle">{description}</span>
      </span>
      <ChevronRight className="mode-arrow" strokeWidth={3.25} aria-hidden="true" />
    </button>
  )
}
