import type { Page } from '@playwright/test'

// Supply landmarks' derived readings at the worker boundary. Keep Chromium's
// virtual media track so release checks still exercise the actual stream.
export async function cameraReadings(page: Page, kind: 'speed' | 'position') {
  await page.addInitScript(profile => {
    const media = navigator.mediaDevices
    const open = media.getUserMedia.bind(media)
    media.getUserMedia = async constraints => {
      const stream = await open(constraints)
      Object.assign(window, { testVideo: stream.getVideoTracks()[0] })
      return stream
    }
    if (profile === 'position') {
      // Synchronize frames with the test clock during the 30-second pause.
      Object.assign(HTMLVideoElement.prototype, {
        requestVideoFrameCallback(callback: VideoFrameRequestCallback) {
          return window.setTimeout(() => {
            const now = performance.now()
            callback(now, { mediaTime: now / 1000, captureTime: now } as VideoFrameCallbackMetadata)
          }, 100)
        },
        cancelVideoFrameCallback: (id: number) => clearTimeout(id),
      })
      Object.assign(window, { createImageBitmap: async () => ({ close() {} }) })
    }
    class MotionWorker {
      onmessage?: (event: MessageEvent) => void
      constructor() {
        const data = { type: 'ready', lines: new Uint16Array([0, 1, 1, 2]), outline: new Uint16Array([2, 0]) }
        queueMicrotask(() => this.onmessage?.(new MessageEvent('message', { data })))
      }
      postMessage({ bitmap, timestampMs, mesh }: { bitmap: ImageBitmap, timestampMs: number, mesh?: boolean }) {
        bitmap.close()
        const pose = document.documentElement.dataset.testPose
        // No reply exercises the stale-frame deadline independently of a
        // detector explicitly reporting an absent face.
        if (pose === 'silent') return
        if (pose === 'lost') {
          this.onmessage?.(new MessageEvent('message', { data: { type: 'result', tracked: false, sample: null } }))
          return
        }
        const yaw = pose === 'jump' ? 60 : pose === 'turn' ? 12 : pose === 'tilted' ? -0.4 : 0
        const pitch = pose === 'nod' ? 12 : pose === 'tilted' ? 1.1 : 0
        const speed = profile === 'speed' ? 60 : 0
        const sample = { timestampMs, yawDeg: yaw, pitchDeg: pitch, smoothedYawDeg: yaw, smoothedPitchDeg: pitch,
          faceCenterX: 0.5, faceCenterY: pose === 'higher' ? 0.3 : 0.5,
          swayDeg: 0, filteredSpeedDps: speed, yawSpeedDps: speed, totalSpeedDps: speed }
        // Supply just enough geometry to test frame lifecycle. The offline
        // fixture and demo separately exercise the full MediaPipe model.
        const data = { type: 'result', tracked: true, sample }
        if (mesh && profile === 'position' && pose !== 'sampleOnly') {
          const points = new Float32Array(478 * 2).fill(0.5)
          points.set([0.3, 0.2, 0.7, 0.2, 0.5, 0.7])
          Object.assign(data, { mesh: { points, aspect: 1 } })
        }
        this.onmessage?.(new MessageEvent('message', { data }))
      }
      terminate() { this.onmessage = undefined }
    }
    Object.assign(window, { Worker: MotionWorker })
  }, kind)
}
