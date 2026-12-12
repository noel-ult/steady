import { useSyncExternalStore } from 'react'
import { ArrowLeftRight, ArrowUpDown, ScanFace } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import type { MotionHistory } from '../family/summary'
import { mirrorPose } from '../session/lesson'
import type { Session } from '../session/machine'
import { CoachHead } from './CoachHead'
import { FaceMesh } from './FaceMesh'

// Render just this block at camera frequency, outside any announcing region.
// The head, mesh and numbers all refer to one local camera, never the example.
export function LivePortrait({ history, t, session }: {
  history: MotionHistory, t: Copy, session: Session
}) {
  const frame = useSyncExternalStore(history.subscribeMirror, history.getMirror)
  const live = session.camera && session.tracking === 'live' && frame
  const fps = live ? history.frameRate() : 0
  const state = session.guide?.motion.state
  const motion = state === 'moved' ? t.moved : state === 'returned' ? t.nearStart : t.liveModel
  const status = !session.camera ? t.camera + ' · ' + t.off : session.tracking === 'lost' ? t.lost : t.loading
  const captions = [t.liveModel, t.lost, t.loading, t.camera + ' · ' + t.off]
  if (session.guide) captions.push(t.moved, t.nearStart)
  return <figure className={'coach-portrait live-portrait' + (live ? ' mirror-portrait' : '')}>
    <figcaption>
      {captions.map(text => <span key={text} className="caption-size" aria-hidden="true" data-size={text} />)}
      <span className={live ? 'live-indicator' : ''}>{live ? motion : status}</span>
      <span className="live-fps">{fps > 0 ? fps + ' fps' : ''}</span>
    </figcaption>
    <div className="live-pair">
      <div className="wireframe">
        {live ? <FaceMesh frame={live.mesh} label={t.mesh} /> : <ScanFace aria-hidden="true" />}
      </div>
      <div className="model-box">
        <CoachHead compact pose={session.camera ? () => mirrorPose(history.latest(), performance.now()) : undefined} />
      </div>
    </div>
    <dl className={'portrait-readings' + (live ? ' live-angles' : '')} aria-hidden={!live}>
      <div>
        <dt><ArrowLeftRight aria-hidden="true" /><span>{t.yaw}</span></dt>
        <dd>{live ? live.sample.smoothedYawDeg.toFixed(1) + '°' : '—'}</dd>
      </div>
      <div>
        <dt><ArrowUpDown aria-hidden="true" /><span>{t.pitch}</span></dt>
        <dd>{live ? live.sample.smoothedPitchDeg.toFixed(1) + '°' : '—'}</dd>
      </div>
    </dl>
  </figure>
}
