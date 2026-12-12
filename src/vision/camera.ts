import { MAX_FRAME_GAP_MS, type MotionSample } from './angles'
import type { FaceReply, FrameRequest } from './face.worker'

export type CameraIssue = 'denied' | 'noCamera' | 'unavailable' | 'model' | 'tracking'
export type CameraStatus = 'loading' | 'live' | 'lost' | 'timed'

interface CameraCallbacks {
  onStatus: (status: CameraStatus, reason?: CameraIssue) => void
  onSample: (sample: MotionSample) => void
}

const LOSS_MS = 2000
const STARTUP_MS = 12000
const FRAME_INTERVAL_MS = 1000 / 15

function release(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop()
}

export function startCamera({ onStatus, onSample }: CameraCallbacks): () => void {
  let stopped = false
  let status: CameraStatus = 'loading'
  let stream: MediaStream | undefined
  let video: HTMLVideoElement | undefined
  let worker: Worker | undefined
  let cancelFrame: (() => void) | undefined
  let deadline: ReturnType<typeof setTimeout>
  let stale: ReturnType<typeof setTimeout>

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
      video.pause()
      video.srcObject = null
    }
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
    deadline = setTimeout(() => timed(reason), ms)
  }

  function lost() {
    if (stopped || status === 'lost') return
    status = 'lost'
    clearTimeout(stale)
    timeout('tracking', LOSS_MS)
    onStatus(status, 'tracking')
  }

  function measured(sample: MotionSample) {
    const age = Math.max(0, performance.now() - sample.timestampMs)
    if (age > MAX_FRAME_GAP_MS) return lost()
    clearTimeout(deadline)
    clearTimeout(stale)
    stale = setTimeout(lost, MAX_FRAME_GAP_MS + 1 - age)
    if (status !== 'live') {
      status = 'live'
      onStatus(status)
    }
    if (!stopped) onSample(sample)
  }

  function run(source: HTMLVideoElement, detector: Worker) {
    let previousMs = -Infinity
    let mediaOriginMs: number | undefined

    // Schedule only on a worker reply. While the bitmap or inference is
    // pending no extra frame is captured, cloned or queued.
    function schedule() {
      if (stopped) return
      if (typeof source.requestVideoFrameCallback === 'function') {
        const id = source.requestVideoFrameCallback(capture)
        cancelFrame = () => source.cancelVideoFrameCallback(id)
      } else {
        const id = requestAnimationFrame(now => capture(now))
        cancelFrame = () => cancelAnimationFrame(id)
      }
    }

    async function capture(now: number, frame?: VideoFrameCallbackMetadata) {
      cancelFrame = undefined
      if (stopped) return
      // Keep the media timeline in the page's monotonic time domain, even
      // on devices that omit the optional camera captureTime field.
      const mediaMs = (frame?.mediaTime ?? source.currentTime) * 1000
      mediaOriginMs ??= (frame?.captureTime ?? now) - mediaMs
      const timestampMs = frame?.captureTime ?? mediaOriginMs + mediaMs
      if (!Number.isFinite(timestampMs) || timestampMs - previousMs < FRAME_INTERVAL_MS - 1) {
        schedule()
        return
      }
      previousMs = timestampMs
      let bitmap: ImageBitmap | undefined
      try {
        bitmap = await createImageBitmap(source)
        if (stopped) {
          bitmap.close()
          return
        }
        detector.postMessage({ bitmap, timestampMs } satisfies FrameRequest, [bitmap])
      } catch {
        bitmap?.close()
        timed(bitmap ? 'model' : 'unavailable')
      }
    }

    detector.onerror = detector.onmessageerror = () => timed('model')
    detector.onmessage = ({ data }: MessageEvent<FaceReply>) => {
      if (stopped) return
      if (data.type === 'error') return timed('model')
      if (data.type === 'ready') {
        timeout('tracking', LOSS_MS)
      } else if (data.tracked && data.sample) {
        measured(data.sample)
      } else if (!data.tracked || status === 'live') {
        // A new seed after a timestamp gap invalidates the last speed.
        lost()
      }
      schedule()
    }
  }

  async function open() {
    if (!globalThis.navigator?.mediaDevices?.getUserMedia || typeof Worker === 'undefined' ||
        typeof createImageBitmap === 'undefined') return disconnected()
    timeout('unavailable', STARTUP_MS)
    try {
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
      for (const track of stream.getTracks()) track.addEventListener('ended', disconnected)
      video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      timeout('unavailable', STARTUP_MS)
      await video.play()
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError') return timed('denied')
      if (name === 'NotFoundError') return timed('noCamera')
      return timed('unavailable')
    }
    if (stopped) return
    try {
      timeout('model', STARTUP_MS)
      worker = new Worker(new URL('./face.worker.ts', import.meta.url), { type: 'module' })
      run(video, worker)
    } catch {
      timed('model')
    }
  }

  onStatus(status)
  void open()
  return stop
}
