import { afterEach, describe, expect, it, vi } from 'vitest'
import { startCamera } from '../src/vision/camera'
import type { FaceReply, FrameRequest } from '../src/vision/face.worker'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.doUnmock('@mediapipe/tasks-vision')
})

it('restricts worker fetch before model startup and returns only motion samples', async () => {
  const origin = 'https://steady.test'
  const base = `${origin}${import.meta.env.BASE_URL}vision/v1`
  const fetch = vi.fn(async () => new Response())
  let initialized!: () => void
  const ready = new Promise<void>(resolve => { initialized = resolve })
  const scope = {
    fetch, location: { origin },
    postMessage: vi.fn((_message: FaceReply) => initialized()),
    onmessage: (_message: { data: FrameRequest }) => {},
  }
  vi.stubGlobal('self', scope)
  const detectForVideo = vi.fn(() => ({
    faceLandmarks: [[{ x: 0, y: 1 }]],
    facialTransformationMatrixes: [{
      rows: 4, columns: 4,
      data: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    }],
  }))
  const forVisionTasks = vi.fn()
  const createFromOptions = vi.fn(async () => ({ detectForVideo }))
  vi.doMock('@mediapipe/tasks-vision', () => ({
    FilesetResolver: { forVisionTasks }, FaceLandmarker: { createFromOptions },
  }))
  await import('../src/vision/face.worker')
  await ready
  expect(scope.postMessage).toHaveBeenCalledWith({ type: 'ready' })
  expect(forVisionTasks).toHaveBeenCalledWith(`${base}/wasm`, true)
  expect(createFromOptions).toHaveBeenCalledWith(undefined, expect.objectContaining({
    runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true,
  }))
  const guarded: typeof globalThis.fetch = globalThis.self.fetch
  await expect(guarded('https://example.invalid/log', { method: 'POST' })).rejects.toThrow()
  await expect(guarded(`${origin}/other`)).rejects.toThrow()
  await expect(guarded(`${base}/face_landmarker.task`, { method: 'POST' })).rejects.toThrow()
  expect(fetch).not.toHaveBeenCalled()
  await guarded(`${base}/face_landmarker.task`)
  expect(fetch).toHaveBeenCalledWith(expect.any(Request), { redirect: 'error', mode: 'same-origin' })

  function frame(timestampMs: number) {
    const close = vi.fn()
    const bitmap = { close } as unknown as ImageBitmap
    scope.onmessage({ data: { bitmap, timestampMs } })
    expect(close).toHaveBeenCalledOnce()
  }
  frame(0)
  expect(scope.postMessage).toHaveBeenLastCalledWith(seed)
  frame(100)
  expect(scope.postMessage).toHaveBeenLastCalledWith({
    type: 'result', tracked: true,
    sample: { timestampMs: 100, yawDeg: 0, yawSpeedDps: 0, totalSpeedDps: 0, filteredSpeedDps: 0 },
  })
  detectForVideo.mockImplementationOnce(() => { throw new Error('Model failed') })
  frame(200)
  expect(scope.postMessage).toHaveBeenLastCalledWith({ type: 'error' })
})

function camera() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  const stream = { getTracks: () => [track] }
  const getUserMedia = vi.fn(async () => stream)
  const bitmap = { close: vi.fn() }
  const createBitmap = vi.fn(async () => bitmap)
  let frame: VideoFrameRequestCallback | undefined
  const video = {
    pause: vi.fn(), play: vi.fn(async () => {}), srcObject: null,
    requestVideoFrameCallback: vi.fn((callback: VideoFrameRequestCallback) => {
      if (frame) throw new Error('Frame already queued')
      frame = callback
      return 1
    }),
    cancelVideoFrameCallback: vi.fn(() => { frame = undefined }),
  }
  const worker = {
    terminate: vi.fn(), postMessage: vi.fn(), onerror: vi.fn(),
    onmessage: (_event: { data: FaceReply }) => {},
  }
  const Worker = vi.fn(class { constructor() { return worker } })
  vi.stubGlobal('Worker', Worker)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('document', { createElement: () => video })
  vi.stubGlobal('createImageBitmap', createBitmap)
  const callbacks = { onSample: vi.fn(), onStatus: vi.fn() }

  function emit(data: FaceReply) {
    worker.onmessage({ data })
  }
  async function ready() {
    const stop = startCamera(callbacks)
    await vi.advanceTimersByTimeAsync(0)
    emit({ type: 'ready' })
    return stop
  }
  function capture(captureTime?: number, mediaTime = performance.now() / 1000) {
    const callback = frame!
    frame = undefined
    return callback(performance.now(), { captureTime, mediaTime } as VideoFrameCallbackMetadata)
  }
  return {
    callbacks, getUserMedia, stream, track, createBitmap, bitmap, video, Worker, worker,
    ready, emit, capture,
  }
}

const seed: FaceReply = { type: 'result', tracked: true, sample: null }
const missing: FaceReply = { type: 'result', tracked: false, sample: null }
function measured(timestampMs = performance.now()): FaceReply {
  return {
    type: 'result', tracked: true,
    sample: { timestampMs, yawDeg: 4, yawSpeedDps: 40, totalSpeedDps: 40, filteredSpeedDps: 40 },
  }
}

describe('camera lifecycle', () => {
  it('uses a silent front camera, one transferable at a time and the capture clock', async () => {
    const c = camera()
    const stop = await c.ready()
    expect(c.getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: expect.objectContaining({
        facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 },
        frameRate: { ideal: 15 },
      }),
    })
    expect(c.Worker).toHaveBeenCalledWith(expect.any(URL), { type: 'module' })
    expect(c.video).toMatchObject({ muted: true, playsInline: true, srcObject: c.stream })
    vi.advanceTimersByTime(200)
    await c.capture(172, 1)
    expect(c.worker.postMessage).toHaveBeenCalledWith({ bitmap: c.bitmap, timestampMs: 172 }, [c.bitmap])
    expect(c.video.requestVideoFrameCallback).toHaveBeenCalledTimes(1)
    c.emit(seed)
    expect(c.callbacks.onSample).not.toHaveBeenCalled()
    vi.advanceTimersByTime(120)
    await c.capture(undefined, 1.03)
    expect(c.createBitmap).toHaveBeenCalledTimes(1)
    await c.capture(undefined, 1.1)
    expect(c.worker.postMessage).toHaveBeenLastCalledWith({ bitmap: c.bitmap, timestampMs: 272 }, [c.bitmap])
    c.emit(measured(272))
    expect(c.callbacks.onStatus.mock.calls).toEqual([['loading'], ['live']])
    expect(c.callbacks.onSample).toHaveBeenCalledTimes(1)
    stop()
    stop()
    expect(c.video.cancelVideoFrameCallback).toHaveBeenCalledOnce()
    expect(c.video.srcObject).toBeNull()
    expect(c.video.pause).toHaveBeenCalledOnce()
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(c.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([
    ['NotAllowedError', 'denied'], ['SecurityError', 'denied'],
    ['NotFoundError', 'noCamera'], ['NotReadableError', 'unavailable'],
  ])(
    'falls back on %s without starting a model', async (name, reason) => {
      const c = camera()
      c.getUserMedia.mockRejectedValueOnce(new DOMException('Camera', name))
      startCamera(c.callbacks)
      await vi.advanceTimersByTimeAsync(0)
      expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', reason)
      expect(c.Worker).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  it('uses timed mode without asking for permission when detection is unsupported', () => {
    const c = camera()
    vi.stubGlobal('Worker', undefined)
    startCamera(c.callbacks)
    expect(c.getUserMedia).not.toHaveBeenCalled()
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'unavailable')
  })

  it('releases a camera granted after the permission timeout', async () => {
    const c = camera()
    let grant!: (stream: typeof c.stream) => void
    c.getUserMedia.mockReturnValueOnce(new Promise(resolve => { grant = resolve }))
    startCamera(c.callbacks)
    vi.advanceTimersByTime(12000)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'unavailable')
    grant(c.stream)
    await vi.advanceTimersByTimeAsync(0)
    expect(c.Worker).not.toHaveBeenCalled()
    expect(c.track.stop).toHaveBeenCalledOnce()
  })

  it('stops a late permission grant without playing video or starting detection', async () => {
    const c = camera()
    const stop = startCamera(c.callbacks)
    stop()
    await vi.advanceTimersByTimeAsync(0)
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(c.video.play).not.toHaveBeenCalled()
    expect(c.Worker).not.toHaveBeenCalled()
    expect(c.callbacks.onStatus.mock.calls).toEqual([['loading']])
  })

  it('closes an in-progress bitmap on stop and ignores late worker replies', async () => {
    const c = camera()
    const stop = await c.ready()
    const pending = c.capture()
    stop()
    await pending
    c.emit(measured())
    expect(c.bitmap.close).toHaveBeenCalledOnce()
    expect(c.worker.postMessage).not.toHaveBeenCalled()
    expect(c.callbacks.onSample).not.toHaveBeenCalled()
  })

  it('closes a bitmap that could not be transferred and releases the stream', async () => {
    const c = camera()
    await c.ready()
    c.worker.postMessage.mockImplementation(() => { throw new Error('Transfer failed') })
    await c.capture()
    expect(c.bitmap.close).toHaveBeenCalledOnce()
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'model')
    expect(c.track.stop).toHaveBeenCalledOnce()
  })

  it.each(['model', 'worker', 'track', 'timeout'])('cleans up on %s failure', async failure => {
    const c = camera()
    startCamera(c.callbacks)
    await vi.advanceTimersByTimeAsync(0)
    if (failure === 'model') c.emit({ type: 'error' })
    if (failure === 'worker') c.worker.onerror()
    if (failure === 'track') c.track.dispatchEvent(new Event('ended'))
    if (failure === 'timeout') vi.advanceTimersByTime(12000)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', failure === 'track' ? 'unavailable' : 'model')
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(c.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('recovers from brief face loss, then times out despite repeated missing frames', async () => {
    const c = camera()
    await c.ready()
    await c.capture()
    c.emit(missing)
    vi.advanceTimersByTime(1300)
    await c.capture()
    c.emit(seed)
    vi.advanceTimersByTime(100)
    await c.capture()
    c.emit(measured())
    vi.advanceTimersByTime(100)
    await c.capture()
    c.emit(missing)
    vi.advanceTimersByTime(1500)
    await c.capture()
    c.emit(missing)
    vi.advanceTimersByTime(499)
    expect(c.track.stop).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(c.callbacks.onStatus.mock.calls).toEqual([
      ['loading'], ['lost', 'tracking'], ['live'], ['lost', 'tracking'], ['timed', 'tracking'],
    ])
    expect(c.callbacks.onSample).toHaveBeenCalledOnce()
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(c.worker.terminate).toHaveBeenCalledOnce()
  })

  it('clears stale speed if inference stalls and ignores its delayed result', async () => {
    const c = camera()
    await c.ready()
    await c.capture()
    c.emit(measured())
    vi.advanceTimersByTime(100)
    await c.capture()
    vi.advanceTimersByTime(300)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('lost', 'tracking')
    c.emit(measured(100))
    expect(c.callbacks.onSample).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(2000)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'tracking')
    expect(c.track.stop).toHaveBeenCalledOnce()
  })

  it('expires a speed relative to capture even if processing took 180 ms', async () => {
    const c = camera()
    const stop = await c.ready()
    await c.capture(0)
    vi.advanceTimersByTime(180)
    c.emit(measured(0))
    vi.advanceTimersByTime(70)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('live')
    vi.advanceTimersByTime(1)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('lost', 'tracking')
    stop()
  })
})
