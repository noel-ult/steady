import { MAX_FRAME_GAP_MS, type MotionSample } from './angles'
import { latestVisionDownload } from './assets'
import type { FaceReply, FrameRequest, MeshTopology } from './face.worker'
import { playDemoVideo } from './demoVideo'

export type CameraIssue = 'denied' | 'noCamera' | 'unavailable' | 'model' | 'tracking'
export type CameraStatus = 'loading' | 'live' | 'lost' | 'timed'

export interface MeshFrame extends MeshTopology {
  points: Float32Array
  aspect: number
}

interface CameraCallbacks {
  onStatus: (status: CameraStatus, reason?: CameraIssue) => void
  onSample: (sample: MotionSample) => void
  demo?: boolean
  wantsMesh?: () => boolean
  onMesh?: (frame: MeshFrame | null) => void
}

const LOSS_MS = 2000
const STARTUP_MS = 12000
const DOWNLOAD_MS = 45_000
const FRAME_INTERVAL_MS = 1000 / 15

function release(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop()
}

export type CameraControl = (() => void) & { setStandby: (value: boolean) => void }

export function startCamera({ onStatus, onSample, demo = false, wantsMesh, onMesh }: CameraCallbacks): CameraControl {
  let stopped = false
  let standby = false
  let generation = 0
  let resumedAt = -Infinity
  let wake: (() => void) | undefined
  let status: CameraStatus = 'loading'
  const demoController = demo ? new AbortController() : undefined
  let showingMesh = false
  let stream: MediaStream | undefined
  let video: HTMLVideoElement | undefined
  let worker: Worker | undefined
  let cancelFrame: (() => void) | undefined
  let deadline: ReturnType<typeof setTimeout>
  let stale: ReturnType<typeof setTimeout>

  function clearMesh() {
    if (!showingMesh) return
    showingMesh = false
    onMesh?.(null)
  }

  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(deadline)
    clearTimeout(stale)
    cancelFrame?.()
    worker?.terminate()
    if (stream) {
      for (const track of stream.getTracks()) track.removeEventListener('ended', disconnected)
      release(stream)
    }
    if (video) {
      video.onended = video.onerror = null
      video.pause()
      if (stream) video.srcObject = null
    }
    demoController?.abort()
    clearMesh()
  }

  function timed(reason: CameraIssue) {
    if (stopped) return
    stop()
    onStatus('timed', reason)
  }

  function disconnected() {
    timed('unavailable')
  }

  function timeout(reason: CameraIssue, ms: number) {
    clearTimeout(deadline)
    if (standby || stopped) return
    deadline = setTimeout(() => timed(reason), ms)
  }

  function setStandby(value: boolean) {
    if (stopped || demo || standby === value) return
    standby = value
    if (stream) {
      for (const track of stream.getTracks()) {
        if (track.readyState === 'ended') return disconnected()
        track.enabled = !standby
      }
    }
    if (standby) {
      // Keep permission for this session, but turn off the video source
      // and reject any unfinished frame from the previous exercise.
      generation++
      clearTimeout(deadline)
      clearTimeout(stale)
      cancelFrame?.()
      cancelFrame = undefined
      clearMesh()
      return
    }
    resumedAt = performance.now()
    status = 'loading'
    onStatus(status)
    timeout(!stream ? 'unavailable' : worker ? 'tracking' : 'model', STARTUP_MS)
    wake?.()
  }

  function lost() {
    // Re-enabled tracks may initially supply black frames. The startup
    // deadline still runs while the device waits for a fresh face.
    if (stopped || standby || status === 'lost' || (generation > 0 && status === 'loading')) return
    status = 'lost'
    clearMesh()
    clearTimeout(stale)
    timeout('tracking', LOSS_MS)
    onStatus(status, 'tracking')
  }

  function measured(sample: MotionSample, mesh?: MeshFrame) {
    const age = Math.max(0, performance.now() - sample.timestampMs)
    if (age > MAX_FRAME_GAP_MS) return lost()
    clearTimeout(deadline)
    clearTimeout(stale)
    stale = setTimeout(lost, MAX_FRAME_GAP_MS + 1 - age)
    if (status !== 'live') {
      status = 'live'
      onStatus(status)
    }
    if (stopped || standby) return
    if (mesh && onMesh && wantsMesh?.()) {
      showingMesh = true
      onMesh(mesh)
    } else {
      clearMesh()
    }
    if (!stopped && !standby) onSample(sample)
  }

  function run(source: HTMLVideoElement, detector: Worker) {
    let previousMs = -Infinity
    let previousMediaMs = -Infinity
    let mediaOriginMs: number | undefined
    let topology: MeshTopology | undefined
    let pending: number | undefined
    let freshAfter = -Infinity

    wake = () => {
      // The media clock can pause or reset while the track is disabled.
      // Leave a genuine discontinuity to reseed the worker's pose filter.
      mediaOriginMs = undefined
      freshAfter = previousMs + MAX_FRAME_GAP_MS
      schedule()
    }

    // Schedule only on a worker reply. While the bitmap or inference is
    // pending no extra frame is captured, cloned or queued.
    function schedule() {
      if (stopped || standby || !topology || pending !== undefined || cancelFrame) return
      const current = generation
      const next = (now: number, frame?: VideoFrameCallbackMetadata) => {
        if (current === generation && !stopped) return capture(current, now, frame)
      }
      if (typeof source.requestVideoFrameCallback === 'function') {
        const id = source.requestVideoFrameCallback(next)
        cancelFrame = () => source.cancelVideoFrameCallback(id)
      } else {
        const id = requestAnimationFrame(next)
        cancelFrame = () => cancelAnimationFrame(id)
      }
    }

    async function capture(current: number, now: number, frame?: VideoFrameCallbackMetadata) {
      cancelFrame = undefined
      // Keep the media timeline in the page's monotonic time domain, even
      // on devices that omit the optional camera captureTime field.
      const mediaMs = (frame?.mediaTime ?? source.currentTime) * 1000
      const warming = generation > 0 && status === 'loading' && frame?.captureTime === undefined
      if ((frame?.captureTime ?? now) < resumedAt) return schedule()
      if (mediaMs === previousMediaMs && (!frame || (warming && mediaOriginMs !== undefined))) return schedule()
      if (generation > 0 && mediaMs < previousMediaMs) mediaOriginMs = undefined
      mediaOriginMs ??= (frame?.captureTime ?? now) - mediaMs
      // The demo loops. A live video clock can jump forward when a device
      // wakes, but no image could have been captured after this callback.
      const timestampMs = demo ? now : Math.min(now, frame?.captureTime ?? mediaOriginMs + mediaMs)
      if (warming && now - timestampMs > MAX_FRAME_GAP_MS) {
        // Some cameras deliver one black frame, then suspend media time
        // while starting up. Use the late frame only to reset the clock.
        mediaOriginMs = now - mediaMs
        previousMediaMs = mediaMs
        return schedule()
      }
      if (!Number.isFinite(timestampMs) || timestampMs <= freshAfter || timestampMs - previousMs < FRAME_INTERVAL_MS - 1) {
        schedule()
        return
      }
      previousMs = timestampMs
      previousMediaMs = mediaMs
      pending = current
      let bitmap: ImageBitmap | undefined
      try {
        bitmap = await createImageBitmap(source)
        if (stopped || generation !== current) {
          bitmap.close()
          pending = undefined
          return schedule()
        }
        const request: FrameRequest = { bitmap, timestampMs }
        if (onMesh && wantsMesh?.()) request.mesh = true
        else clearMesh()
        detector.postMessage(request, [bitmap])
      } catch {
        bitmap?.close()
        pending = undefined
        if (generation !== current) return schedule()
        timed(bitmap ? 'model' : 'unavailable')
      }
    }

    detector.onerror = detector.onmessageerror = () => timed('model')
    detector.onmessage = ({ data }: MessageEvent<FaceReply>) => {
      if (stopped) return
      if (data.type === 'result' && pending === undefined) return
      if (data.type !== 'ready') {
        const oldFrame = pending !== undefined && pending !== generation
        pending = undefined
        if (oldFrame) return schedule()
      }
      if (data.type === 'error') return timed('model')
      if (data.type === 'ready') {
        topology = { lines: data.lines, outline: data.outline }
        timeout('tracking', generation ? STARTUP_MS : LOSS_MS)
      } else if (standby) {
        return
      } else if (data.tracked && data.sample) {
        measured(data.sample, data.mesh && topology ? { ...topology, ...data.mesh } : undefined)
      } else if (!data.tracked || status === 'live') {
        // A new seed after a timestamp gap invalidates the last speed.
        lost()
      }
      schedule()
    }
  }

  async function open() {
    if ((!demo && !globalThis.navigator?.mediaDevices?.getUserMedia) || typeof Worker === 'undefined' ||
        typeof createImageBitmap === 'undefined') return disconnected()
    timeout('unavailable', STARTUP_MS)
    try {
      video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      if (demoController) {
        await playDemoVideo(video, demoController.signal)
      } else {
        const granted = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 640 }, height: { ideal: 480 },
            // The capture loop already limits inference. Accept fixed-rate cameras too.
            frameRate: { ideal: 15 },
          },
        })
        if (stopped) return release(granted)
        stream = granted
        for (const track of stream.getTracks()) {
          if (track.readyState === 'ended') return disconnected()
          track.addEventListener('ended', disconnected)
          if (standby) track.enabled = false
        }
        video.srcObject = stream
        timeout('unavailable', STARTUP_MS)
        await video.play()
      }
      if (stopped) return
      video.onended = video.onerror = disconnected
    } catch (error) {
      if (demo) return timed('unavailable')
      const name = error instanceof Error ? error.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError') return timed('denied')
      if (name === 'NotFoundError') return timed('noCamera')
      return timed('unavailable')
    }
    try {
      // Permission and playback keep their short deadlines. A cold install can
      // take longer to cache the model, even while the rest of the app works.
      timeout('model', DOWNLOAD_MS)
      const cached = await latestVisionDownload()
      if (stopped) return
      // If storage failed, the worker itself must fetch the files online.
      if (cached) timeout('model', STARTUP_MS)
      worker = new Worker(new URL('./face.worker.ts', import.meta.url), { type: 'module' })
      run(video, worker)
    } catch {
      timed('model')
    }
  }

  onStatus(status)
  void open()
  return Object.assign(stop, { setStandby })
}
