import { Pause, Play, Square } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import type { Intent } from '../session/machine'
import { UnwellButton } from './UnwellButton'

export function SessionControls({ t, send, paused }: {
  t: Copy, send: (action: Intent) => void, paused: boolean
}) {
  const ToggleIcon = paused ? Play : Pause
  return (
    <div className="action-stack">
      <div className="action-row">
        <button className="action primary" onClick={() => send({ type: paused ? 'resume' : 'pause' })}>
          <ToggleIcon fill="currentColor" aria-hidden="true" /> {paused ? t.resume : t.pause}
        </button>
        <button className="action primary" onClick={() => send({ type: 'home' })}>
          <Square fill="currentColor" aria-hidden="true" /> {t.stop}
        </button>
      </div>
      <UnwellButton label={t.unwell} onClick={() => send({ type: 'unwell' })} />
    </div>
  )
}
