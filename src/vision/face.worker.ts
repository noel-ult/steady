import { MotionTracker, type MotionSample } from './angles'
import { VISION_CACHE, visionAssets } from './assets'
import { faceCenter } from './movement'

export interface FrameRequest {
  bitmap: ImageBitmap
  timestampMs: number
  mesh?: boolean
}

export interface MeshTopology {
  lines: Uint16Array
  outline: Uint16Array
}

export type FaceReply =
  | ({ type: 'ready' } & MeshTopology)
  | { type: 'error' }
  | { type: 'result'; tracked: boolean; sample: MotionSample | null; mesh?: { points: Float32Array, aspect: number } }

function reply(message: FaceReply, transfer?: Transferable[]) {
  if (transfer) self.postMessage(message, { transfer })
  else self.postMessage(message)
}

function edges(connections: { start: number, end: number }[]) {
  return new Uint16Array(connections.flatMap(({ start, end }) => [start, end]))
}

// Live previews only need normalized image coordinates. Exclude depth, scores and pixels.
function meshPoints(landmarks?: { x: number, y: number }[]) {
  if (landmarks?.length !== 478) return
  const points = new Float32Array(landmarks.length * 2)
  for (let i = 0; i < landmarks.length; i++) {
    const { x, y } = landmarks[i]
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    points[2 * i] = x
    points[2 * i + 1] = y
  }
  return points
}

async function initialize() {
  const { model: modelAssetPath, binary, wasmPath } = visionAssets()

  // MediaPipe 1.4 also uses fetch for metrics. Restrict this dedicated
  // worker before loading the SDK, without touching the page's fetch.
  const allowed = new Set([modelAssetPath, binary])
  const localFetch = self.fetch.bind(self)
  self.fetch = async (input, init) => {
    const request = new Request(input, init)
    if (request.method !== 'GET' || !allowed.has(request.url)) {
      throw new TypeError('Only local vision assets are permitted')
    }
    // An installing service worker cannot intercept the first visit yet.
    // Check only the pinned cache and only after applying the allowlist.
    try {
      const cached = await self.caches?.match(request, { cacheName: VISION_CACHE, ignoreVary: true })
      if (cached?.status === 200 && !cached.redirected) return cached
    } catch { /* Continue online when the browser blocks Cache Storage. */ }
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
  self.onmessage = ({ data: { bitmap, timestampMs, mesh } }: MessageEvent<FrameRequest>) => {
    try {
      const result = landmarker.detectForVideo(bitmap, timestampMs)
      const sample = tracker.measure(result.facialTransformationMatrixes[0], timestampMs)
      if (sample) Object.assign(sample, faceCenter(result.faceLandmarks[0]))
      const data = { type: 'result', tracked: tracker.tracking, sample } as const
      const points = mesh && sample && meshPoints(result.faceLandmarks[0])
      if (points && bitmap.width > 0 && bitmap.height > 0) {
        reply({ ...data, mesh: { points, aspect: bitmap.width / bitmap.height } }, [points.buffer])
      } else {
        reply(data)
      }
    } catch {
      reply({ type: 'error' })
    } finally {
      bitmap.close()
    }
  }
  // Index buffers are constant for the entire session and contain no face data.
  const lines = edges(FaceLandmarker.FACE_LANDMARKS_TESSELATION)
  const outline = edges([
    ...FaceLandmarker.FACE_LANDMARKS_CONTOURS,
    ...FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS,
    ...FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS,
  ])
  reply({ type: 'ready', lines, outline }, [lines.buffer, outline.buffer])
}

void initialize().catch(() => reply({ type: 'error' }))
