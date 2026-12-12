import type { MotionSample } from './angles'
import { latestVisionDownload } from './assets'
import type { MeshFrame } from './camera'
import { nearestStill, sheetSize, type HeadPose } from './coachHead'
import type { FaceReply, FrameRequest, MeshTopology } from './face.worker'

interface ExampleOptions {
  poseAt: (ms: number) => HeadPose
  onFrame: (ms: number, sample: MotionSample | null, mesh: MeshFrame | null) => boolean
  onError: () => void
}

const STEP_MS = 100
const END_MS = 20_000
const DOWNLOAD_MS = 45_000
const WORKER_MS = 12_000

// Source time belongs to the animation. A slow worker or a paused tab can
// delay playback, but neither should skip poses or change measured speeds.
export function startExamplePlayer({ poseAt, onFrame, onError }: ExampleOptions) {
  const controller = new AbortController()
  const { signal } = controller
  let sheet: ImageBitmap | undefined
  let tileContext: OffscreenCanvasRenderingContext2D | null = null
  let worker: Worker | undefined
  let deadline: ReturnType<typeof setTimeout>
  let timer: ReturnType<typeof setTimeout> | undefined
  let paused = false
  let pending: (() => void) | undefined
  let awaitingResult = false
  let due = 0
  let ms = 0

  function stop() {
    if (signal.aborted) return
    controller.abort()
    clearTimeout(timer)
    clearTimeout(deadline)
    pending = undefined
    worker?.terminate()
    sheet?.close()
    tileContext = null
    worker = sheet = undefined
  }

  function fail() {
    if (signal.aborted) return
    stop()
    onError()
  }

  function timeout(wait: number) {
    clearTimeout(deadline)
    deadline = setTimeout(fail, wait)
  }

  function pause() {
    if (paused || signal.aborted) return
    paused = true
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
      pending = schedule
    }
  }

  function resume() {
    if (!paused || signal.aborted) return
    paused = false
    const next = pending
    pending = undefined
    next?.()
  }

  function schedule() {
    if (paused) pending = schedule
    else timer = setTimeout(capture, Math.max(0, due - performance.now()))
  }

  async function capture() {
    timer = undefined
    if (signal.aborted || !sheet || !worker) return
    if (paused) {
      pending = capture
      return
    }
    due = performance.now() + STEP_MS
    timeout(WORKER_MS)
    let bitmap: ImageBitmap | undefined
    try {
      // FaceMesh mirrors its input. Reverse the sheet yaw so the landmarks
      // and the illustrated head turn towards the same side of the screen.
      const pose = poseAt(ms)
      const tile = nearestStill({ yaw: -pose.yaw, pitch: pose.pitch })
      const w = sheet.width / sheetSize, h = sheet.height / sheetSize
      const x = (tile % sheetSize) * w, y = Math.floor(tile / sheetSize) * h
      if (tileContext) {
        // A crop of an ImageBitmap can still share its source sheet. In Zen
        // the worker read tile zero for every pose after transfer. Give the
        // worker an independent, tile-sized image with a zero origin.
        tileContext.drawImage(sheet, x, y, w, h, 0, 0, w, h)
        bitmap = tileContext.canvas.transferToImageBitmap()
      } else {
        bitmap = await createImageBitmap(sheet, x, y, w, h)
      }
      if (signal.aborted || paused) {
        bitmap.close()
        clearTimeout(deadline)
        if (!signal.aborted) pending = capture
        return
      }
      const request: FrameRequest = { bitmap, timestampMs: ms, mesh: true }
      awaitingResult = true
      worker.postMessage(request, [bitmap])
    } catch {
      bitmap?.close()
      fail()
    }
  }

  function present(result: Extract<FaceReply, { type: 'result' }>, topology: MeshTopology) {
    if (paused) {
      // Retain at most one reply and display it exactly once on resume.
      pending = () => {
        due = performance.now() + STEP_MS
        present(result, topology)
      }
      return
    }
    const sample = result.tracked ? result.sample : null
    const mesh = sample && result.mesh ? { ...topology, ...result.mesh } : null
    try {
      if (!onFrame(ms, sample, mesh) || ms >= END_MS) return stop()
    } catch {
      return fail()
    }
    if (signal.aborted) return
    ms += STEP_MS
    schedule()
  }

  async function open() {
    if (signal.aborted) return
    if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return fail()
    timeout(DOWNLOAD_MS)
    const [cached, response] = await Promise.all([
      latestVisionDownload(),
      fetch(import.meta.env.BASE_URL + 'coach/poses.webp', { mode: 'same-origin', redirect: 'error', signal }),
    ])
    if (signal.aborted) return
    if (response.status !== 200) return fail()
    const blob = await response.blob()
    if (signal.aborted) return
    const image = await createImageBitmap(blob)
    if (signal.aborted) return image.close()
    sheet = image
    if (!image.width || !image.height || image.width % sheetSize || image.height % sheetSize) return fail()
    if (typeof OffscreenCanvas !== 'undefined' && typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function') {
      const surface = new OffscreenCanvas(image.width / sheetSize, image.height / sheetSize)
      tileContext = surface.getContext('2d', { alpha: false })
    }

    timeout(cached ? WORKER_MS : DOWNLOAD_MS)
    worker = new Worker(new URL('./face.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = worker.onmessageerror = fail
    let topology: MeshTopology | undefined
    worker.onmessage = ({ data }: MessageEvent<FaceReply>) => {
      if (signal.aborted) return
      clearTimeout(deadline)
      if (data.type === 'ready' && !topology) {
        topology = { lines: data.lines, outline: data.outline }
        void capture()
      } else if (data.type === 'result' && topology && awaitingResult) {
        if (data.sample && data.sample.timestampMs !== ms) return fail()
        awaitingResult = false
        present(data, topology)
      } else fail()
    }
  }

  // Let an immediate unmount cancel before starting any downloads.
  void Promise.resolve().then(open).catch(fail)
  return { stop, pause, resume }
}
