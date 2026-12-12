import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Eye, FileChartColumn, Pause, Play, RotateCcw, ScanFace, Square, VideoOff } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import { CoachHead } from '../components/CoachHead'
import { FaceMesh } from '../components/FaceMesh'
import { ShiftTargets } from '../components/ShiftTargets'
import { UnwellButton } from '../components/UnwellButton'
import { clockText } from '../session/clock'
import { EXAMPLE_MS, ExampleTracker, trackedPose, type ExampleResult } from '../session/trackedExample'
import type { ShiftGuide } from '../session/shiftGuide'
import type { MotionSample } from '../vision/angles'
import type { MeshFrame } from '../vision/camera'
import { startExamplePlayer } from '../vision/examplePlayer'

interface Props {
  t: Copy
  reducedMotion: boolean
  narrate: () => void
  quiet: () => void
  back: () => void
  unwell: () => void
  open: (report?: ExampleResult) => void
}

interface Frame {
  ms: number
  guide: ShiftGuide
  sample: MotionSample | null
  mesh: MeshFrame | null
  shifts: number
  result?: ExampleResult
}

const steps = {
  sunEyes: 'exampleSunEyes', sunHead: 'exampleSunHead', leafEyes: 'exampleLeafEyes',
  leafHead: 'exampleLeafHead', restHead: 'modelFinished',
} as const

function reading(n: number | undefined, unit = '°') {
  return n === undefined ? '—' : (Math.abs(n) < .05 ? '0.0' : n.toFixed(1)) + unit
}

export function TrackingExample({ t, narrate, quiet, reducedMotion, back, unwell, open }: Props) {
  const [run, setRun] = useState(0)
  const [frame, setFrame] = useState<Frame>()
  const [paused, setPaused] = useState(false)
  const [failed, setFailed] = useState(false)
  const player = useRef<ReturnType<typeof startExamplePlayer>>(null)
  const describe = useEffectEvent(narrate)
  const silence = useEffectEvent(quiet)
  const heading = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    const tracker = new ExampleTracker()
    let finished = false
    const instance = startExamplePlayer({
      poseAt: trackedPose,
      onFrame(ms, sample, mesh) {
        if (!ms) describe()
        const update = tracker.observe(ms, sample)
        setFrame({ ms, sample, mesh, ...update })
        finished = !!update.result
        if (finished) silence()
        return !finished
      },
      onError() {
        finished = true
        silence()
        setFrame(undefined)
        setPaused(false)
        setFailed(true)
      },
    })
    player.current = instance
    const hide = () => {
      if (!finished) {
        instance.pause()
        silence()
        setPaused(true)
      }
    }
    const visibility = () => { if (document.hidden) hide() }
    if (document.hidden) hide()
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', visibility)
      instance.stop()
      player.current = null
      silence()
    }
  }, [run])

  function restart() {
    setFrame(undefined)
    setPaused(false)
    setFailed(false)
    setRun(n => n + 1)
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }

  function toggle() {
    if (paused) player.current?.resume()
    else {
      quiet()
      player.current?.pause()
    }
    setPaused(!paused)
  }

  const cue = frame?.guide.cue
  const result = frame?.result
  const done = failed || !!result
  const ms = frame?.ms ?? 0
  const sample = reducedMotion && !done ? null : frame?.sample
  const CueIcon = cue?.endsWith('Eyes') ? Eye : ScanFace
  const caption = failed ? t.trackingFailed : paused ? t.paused : cue ? t[steps[cue]] : t.startingExample

  return <article className="tracking-example" aria-labelledby="example-title" data-cue={cue} data-paused={paused}>
    <div className="report-nav">
      <button type="button" className="tool square" onClick={back} aria-label={t.reportFamily}>
        <ArrowLeft aria-hidden="true" />
      </button>
      <span className="example-tag">
        <VideoOff aria-hidden="true" />
        <span>{t.exampleLabel}</span><span className="short-label">{t.watchLabel}</span>
      </span>
      <UnwellButton label={t.unwell} onClick={unwell} />
    </div>
    <header>
      <h1 id="example-title" ref={heading} tabIndex={-1} aria-describedby="example-note">{t.exampleTitle}</h1>
      <p id="example-note">{t.modelWatch}</p>
    </header>
    <div className="example-stage">
      <div className="example-illustration">
        <ShiftTargets t={t} cue={cue}>
          <div className="model-box">
            <CoachHead pose={!reducedMotion && !failed ? () => trackedPose(ms) : undefined} />
          </div>
        </ShiftTargets>
        <div className="example-caption">
          {!failed && !paused && cue && !result && <CueIcon aria-hidden="true" />}
          <p role="status">{caption}</p>
        </div>
      </div>
      <div className="example-measures">
        <div className="example-mesh">
          {frame?.mesh && !reducedMotion
            ? <FaceMesh frame={frame.mesh} label={t.modelMesh} />
            : <span><ScanFace aria-hidden="true" />{reducedMotion && !done ? t.modelStill : t.exampleLabel}</span>}
        </div>
        <dl>
          <div><dt>{t.modelYaw}</dt><dd>{reading(sample?.smoothedYawDeg)}</dd></div>
          <div><dt>{t.modelPitch}</dt><dd>{reading(sample?.smoothedPitchDeg)}</dd></div>
          <div><dt>{t.modelSpeed}</dt><dd>{reading(sample?.filteredSpeedDps, '°/s')}</dd></div>
        </dl>
      </div>
    </div>
    {!failed && <div className="example-progress">
      <p>{t.shiftsSeen} <strong>{frame?.sample ? frame.shifts : '—'}</strong></p>
      <progress aria-label={t.modelProgress} value={reducedMotion && !done ? Math.floor(ms / 1000) * 1000 : ms}
        max={result?.focusMs ?? EXAMPLE_MS} />
      <span>{clockText(ms / 1000)} / {clockText((result?.focusMs ?? EXAMPLE_MS) / 1000)}</span>
    </div>}
    <div className="example-actions">
      <button type="button" className="action secondary" onClick={done ? restart : toggle}>
        {done ? <RotateCcw aria-hidden="true" /> : paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
        {failed ? t.retry : done ? t.replayGuide : paused ? t.resume : t.pause}
      </button>
      <button type="button" className={'action ' + (done ? 'primary example-report' : 'secondary')}
        onClick={done ? () => open(result) : back}>
        {done ? <FileChartColumn aria-hidden="true" /> : <Square aria-hidden="true" />}
        {failed ? t.sampleReport : done ? t.openModelReport : t.stop}
      </button>
    </div>
  </article>
}
