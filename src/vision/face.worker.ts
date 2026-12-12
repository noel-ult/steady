import { MotionTracker, type MotionSample } from './angles'

export interface FrameRequest {
  bitmap: ImageBitmap
  timestampMs: number
}

export type FaceReply =
  | { type: 'ready' }
  | { type: 'error' }
  | { type: 'result'; tracked: boolean; sample: MotionSample | null }

function reply(message: FaceReply) {
  self.postMessage(message)
}

async function initialize() {
  const directory = new URL(`${import.meta.env.BASE_URL}vision/v1/`, self.location.origin)
  if (directory.origin !== self.location.origin) throw new Error('Non-local model path')
  const modelAssetPath = new URL('face_landmarker.task', directory).href
  const wasmPath = new URL('wasm', directory).href

  // MediaPipe 1.4 also uses fetch for metrics. Restrict this dedicated
  // worker before loading the SDK, without touching the page's fetch.
  const allowed = new Set([modelAssetPath, `${wasmPath}/vision_wasm_module_internal.wasm`])
  const localFetch = self.fetch.bind(self)
  self.fetch = async (input, init) => {
    const request = new Request(input, init)
    if (request.method !== 'GET' || !allowed.has(request.url)) {
      throw new TypeError('Only local vision assets are permitted')
    }
    return localFetch(request, { mode: 'same-origin', redirect: 'error' })
  }

  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
  const files = await FilesetResolver.forVisionTasks(wasmPath, true)
  const landmarker = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: true,
  })
  const tracker = new MotionTracker()
  self.onmessage = ({ data: { bitmap, timestampMs } }: MessageEvent<FrameRequest>) => {
    try {
      const result = landmarker.detectForVideo(bitmap, timestampMs)
      const sample = tracker.measure(result.facialTransformationMatrixes[0], timestampMs)
      reply({ type: 'result', tracked: tracker.tracking, sample })
    } catch {
      reply({ type: 'error' })
    } finally {
      bitmap.close()
    }
  }
  reply({ type: 'ready' })
}

void initialize().catch(() => reply({ type: 'error' }))
