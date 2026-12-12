import { useSyncExternalStore } from 'react'
import { ArrowLeftRight, ArrowUpDown, Eye, EyeOff } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import type { MotionHistory } from '../family/summary'
import { FaceMesh } from './FaceMesh'
import './PracticeMesh.css'

export function PracticeMesh({ t, history, hidden, toggle }: {
  t: Copy, history: MotionHistory, hidden: boolean, toggle: () => void
}) {
  // Read both angles and the mesh from the same frame. Keep these rapid
  // updates outside live regions so they cannot interrupt spoken guidance.
  const frame = useSyncExternalStore(history.subscribeMirror, history.getMirror)
  if (!frame) return null
  const { smoothedYawDeg, smoothedPitchDeg } = frame.sample
  const fps = history.frameRate()
  const Icon = hidden ? Eye : EyeOff
  const label = hidden ? t.showTracking : t.hideTracking
  return (
    <div className="practice-mesh">
      {!hidden && <>
        <div className="mesh-stage">
          <FaceMesh frame={frame.mesh} label={t.mesh} />
          {fps > 0 && <span className="mesh-fps">{fps} fps</span>}
        </div>
        <dl className="angles">
          <div>
            <dt><ArrowLeftRight aria-hidden="true" /><span>{t.yaw}</span></dt>
            <dd>{smoothedYawDeg.toFixed(1)}°</dd>
          </div>
          <div>
            <dt><ArrowUpDown aria-hidden="true" /><span>{t.pitch}</span></dt>
            <dd>{smoothedPitchDeg.toFixed(1)}°</dd>
          </div>
        </dl>
      </>}
      <button type="button" className="mesh-toggle" aria-label={label} title={label} onClick={toggle}>
        <Icon aria-hidden="true" />
        {hidden && <span>{label}</span>}
      </button>
    </div>
  )
}
