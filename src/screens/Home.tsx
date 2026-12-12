import type { Mode } from '../types'
import type { Copy } from '../accessibility/translations'
import { ModeCard } from '../components/ModeCard'

export function Home({ t, choose }: {
  t: Copy, choose: (mode: Exclude<Mode, 'home'>) => void
}) {
  return (
    <div className="home-view">
      <h1 tabIndex={-1}>{t.title}</h1>
      <div className="choices grid">
        <ModeCard mode="unwell" label={t.unwell} description={t.help} choose={choose} />
        <ModeCard mode="practice" label={t.practice} description={t.practiceTime} choose={choose} />
        <ModeCard mode="standing" label={t.standing} description={t.standingTime} choose={choose} />
      </div>
    </div>
  )
}
