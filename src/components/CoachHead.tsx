import { useEffect, useEffectEvent, useId, useRef } from 'react'
import { createBust, displayPose, nearestStill, neutral, sheetSize, type HeadPose } from '../vision/coachHead'

const assets = import.meta.env.BASE_URL + 'coach/'

// The parent supplies either an example pose or estimated head orientation.
// Read it locally so the page and its visual target stay off the frame loop.
export function CoachHead({ pose, illustration, fixedGaze = false, compact = false }: {
  pose?: () => HeadPose, illustration?: HeadPose, fixedGaze?: boolean, compact?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const image = useRef<SVGImageElement>(null)
  const read = useEffectEvent(() => displayPose(pose?.() ?? neutral))
  const shirt = useId()
  const active = Boolean(pose)
  // A still lesson uses the same pre-rendered angles without an animation loop,
  // video, canvas or WebGL. Welcome and rest use only the neutral portrait.
  const tile = !active && illustration ? nearestStill(illustration) : 0
  const sheet = assets + (fixedGaze ? 'example.webp' : 'poses.webp')

  useEffect(() => {
    if (!active) return
    const root = container.current!
    const surface = canvas.current!
    const still = image.current!
    const controller = new AbortController()
    const { signal } = controller
    let frame = 0, last = -Infinity
    let previous: HeadPose | undefined
    let render: ((current: HeadPose) => void) | undefined
    let gl: WebGL2RenderingContext | null = null

    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      if (!render || now - last < 1000 / 24) return
      last = now
      const current = read()
      if (current.yaw === previous?.yaw && current.pitch === previous.pitch &&
          current.gazeYaw === previous.gazeYaw && current.gazePitch === previous.gazePitch) return
      render(current)
      previous = current
      root.dataset.yaw = String(current.yaw)
      root.dataset.pitch = String(current.pitch)
      if (current.gazeYaw !== undefined) root.dataset.gazeYaw = String(current.gazeYaw)
      else delete root.dataset.gazeYaw
      if (current.gazePitch !== undefined) root.dataset.gazePitch = String(current.gazePitch)
      else delete root.dataset.gazePitch
    }

    // SVG crops the local contact sheet without needing any canvas permission.
    function showStills() {
      if (signal.aborted) return
      surface.hidden = true
      root.dataset.renderer = 'still'
      let tile = -1
      previous = undefined
      render = current => {
        const next = nearestStill(current, tile)
        if (next === tile) return
        tile = next
        still.setAttribute('x', String(-(tile % sheetSize) * 400))
        still.setAttribute('y', String(-Math.floor(tile / sheetSize) * 320))
      }
      still.setAttribute('href', sheet)
    }

    async function load() {
      if (signal.aborted) return
      gl = surface.getContext('webgl2', { alpha: false, antialias: !compact })
      if (!gl || typeof createImageBitmap !== 'function') return
      surface.addEventListener('webglcontextlost', showStills, { signal })
      const response = await fetch(assets + 'head.glb', { signal })
      if (!response.ok) return
      const draw = await createBust(gl, await response.arrayBuffer())
      if (signal.aborted || gl.isContextLost()) return
      previous = undefined
      render = current => {
        draw(current, fixedGaze)
        if (surface.hidden) {
          still.removeAttribute('href')
          surface.hidden = false
          root.dataset.renderer = 'webgl'
        }
      }
    }

    // Start the small pose sheet first so even a slow model download can show
    // the example in time with its narration. Skip Strict Mode's trial mount.
    frame = requestAnimationFrame(now => {
      showStills()
      void load().catch(() => { /* Disabled WebGL or an unavailable model leaves the sheet active. */ })
      tick(now)
    })
    return () => {
      cancelAnimationFrame(frame)
      controller.abort()
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [active, fixedGaze, sheet, compact])

  return (
    <div className="coach-head relative block h-full w-full overflow-hidden" ref={container}
      key={active ? (fixedGaze ? 'example' : 'mirror') : 'portrait'} data-fixed-gaze={fixedGaze}
      data-renderer="still" data-yaw={0} data-pitch={0} aria-hidden="true">
      <img className="block h-full w-full" src={assets + 'centre.webp'} width={600} height={480} alt="" />
      {active && <canvas className="absolute inset-0 h-full w-full" width={compact ? 320 : 600}
        height={compact ? 256 : 480} hidden ref={canvas} />}
      <svg className="absolute inset-0 block! h-full! w-full!" viewBox="0 0 400 320" aria-hidden="true">
        <image ref={image} width={400 * sheetSize} height={320 * sheetSize}
          href={tile ? sheet : undefined} x={-(tile % sheetSize) * 400} y={-Math.floor(tile / sheetSize) * 320} />
        <defs>
          <linearGradient id={shirt}>
            <stop stopColor="#146568" />
            <stop offset=".47" stopColor="#0d6066" />
            <stop offset="1" stopColor="#08474c" />
          </linearGradient>
        </defs>
        <path d="M140 255 Q200 290 260 255 Q241 284 200 286 Q159 284 140 255" fill="#11484b" />
        <path d="M0 320 V307 C34 288 104 289 140 254 C148 284 252 284 260 254 C296 289 366 288 400 307 V320Z"
          fill={'url(#' + shirt + ')'} />
      </svg>
    </div>
  )
}
