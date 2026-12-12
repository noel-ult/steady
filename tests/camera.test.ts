import { afterEach, describe, expect, it, vi } from 'vitest'
import { startCamera } from '../src/vision/camera'
import * as assets from '../src/vision/assets'
import type { FaceReply, FrameRequest } from '../src/vision/face.worker'

const topology = { lines: new Uint16Array([0, 1]), outline: new Uint16Array([1, 2, 469, 470, 474, 475]) }
const initialized: FaceReply = { type: 'ready', ...topology }

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.doUnmock('@mediapipe/tasks-vision')
})

it('restricts worker fetch, transfers static topology once and sends only requested mesh data', async () => {
  const origin = 'https://steady.test'
  const base = `${origin}${import.meta.env.BASE_URL}vision/v1`
  const fetch = vi.fn(async () => new Response())
  let resolveReady!: () => void
  const ready = new Promise<void>(resolve => { resolveReady = resolve })
  const scope = {
    fetch, location: { origin },
    postMessage: vi.fn((_message: FaceReply, _options?: StructuredSerializeOptions) => resolveReady()),
    onmessage: (_message: { data: FrameRequest }) => {},
  }
  vi.stubGlobal('self', scope)
  const landmarks = Array.from({ length: 478 }, (_, i) => ({ x: i / 477, y: 0.5, z: -0.2 }))
  const detectForVideo = vi.fn(() => ({
    faceLandmarks: [landmarks],
    facialTransformationMatrixes: [{
      rows: 4, columns: 4,
      data: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    }],
  }))
  const forVisionTasks = vi.fn()
  const createFromOptions = vi.fn(async () => ({ detectForVideo }))
  vi.doMock('@mediapipe/tasks-vision', () => ({
    FilesetResolver: { forVisionTasks },
    FaceLandmarker: {
      createFromOptions,
      FACE_LANDMARKS_TESSELATION: [{ start: 0, end: 1 }],
      FACE_LANDMARKS_CONTOURS: [{ start: 1, end: 2 }],
      FACE_LANDMARKS_LEFT_IRIS: [{ start: 469, end: 470 }],
      FACE_LANDMARKS_RIGHT_IRIS: [{ start: 474, end: 475 }],
    },
  }))
  await import('../src/vision/face.worker')
  await ready
  expect(scope.postMessage).toHaveBeenCalledWith(initialized, {
    transfer: [topology.lines.buffer, topology.outline.buffer],
  })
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

  const cached = new Response('cached file')
  const match = vi.fn(async () => cached)
  Object.assign(scope, { caches: { match } })
  await expect(guarded(`${base}/wasm/vision_wasm_module_internal.js`)).rejects.toThrow()
  await expect(guarded(`${base}/face_landmarker.task`, { method: 'POST' })).rejects.toThrow()
  expect(match).not.toHaveBeenCalled()
  for (const path of ['face_landmarker.task', 'wasm/vision_wasm_module_internal.wasm']) {
    await expect(guarded(`${base}/${path}`)).resolves.toBe(cached)
    expect(match).toHaveBeenLastCalledWith(expect.any(Request), { cacheName: 'steady-vision-v1', ignoreVary: true })
  }
  expect(fetch).toHaveBeenCalledOnce()
  match.mockRejectedValueOnce(new DOMException('Storage denied', 'SecurityError'))
  await guarded(`${base}/face_landmarker.task`)
  expect(fetch).toHaveBeenCalledTimes(2)

  function frame(timestampMs: number, mesh = false) {
    const close = vi.fn()
    const bitmap = { close, width: 640, height: 480 } as ImageBitmap
    scope.onmessage({ data: { bitmap, timestampMs, mesh } })
    expect(close).toHaveBeenCalledOnce()
  }
  frame(0)
  expect(scope.postMessage).toHaveBeenLastCalledWith(seed)
  frame(100)
  expect(scope.postMessage).toHaveBeenLastCalledWith({
    type: 'result', tracked: true,
    sample: expect.objectContaining({ timestampMs: 100, yawDeg: 0, yawSpeedDps: 0, totalSpeedDps: 0, filteredSpeedDps: 0 }),
  })
  frame(200, true)
  const [result, options] = scope.postMessage.mock.calls.at(-1)!
  if (result.type !== 'result' || !result.mesh) throw new Error('Missing mesh')
  const { points, aspect } = result.mesh
  expect(points).toHaveLength(956)
  expect([points[0], points[1], points[954], points[955]]).toEqual([0, 0.5, 1, 0.5])
  expect(aspect).toBeCloseTo(4 / 3)
  expect(options?.transfer).toEqual([points.buffer])
  expect(result).not.toHaveProperty('lines')
  expect(result).not.toHaveProperty('bitmap')
  frame(300)
  expect(scope.postMessage.mock.calls.at(-1)![0]).not.toHaveProperty('mesh')
  landmarks[10].x = NaN
  frame(400, true)
  expect(scope.postMessage.mock.calls.at(-1)![0]).toMatchObject({ type: 'result', tracked: true })
  expect(scope.postMessage.mock.calls.at(-1)![0]).not.toHaveProperty('mesh')
  detectForVideo.mockImplementationOnce(() => { throw new Error('Model failed') })
  frame(500)
  expect(scope.postMessage).toHaveBeenLastCalledWith({ type: 'error' })
})

function camera() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  const track = Object.assign(new EventTarget(), { stop: vi.fn(), enabled: true, readyState: 'live' })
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
  async function ready(options: Partial<Parameters<typeof startCamera>[0]> = {}) {
    const stop = startCamera({ ...callbacks, ...options })
    await vi.advanceTimersByTimeAsync(0)
    emit(initialized)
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
function measured(timestampMs = performance.now()) {
  return {
    type: 'result', tracked: true,
    sample: {
      timestampMs, yawDeg: 4, pitchDeg: 1, smoothedYawDeg: 2, smoothedPitchDeg: 0.5, swayDeg: 0.2,
      yawSpeedDps: 40, totalSpeedDps: 40, filteredSpeedDps: 40,
    },
  } satisfies FaceReply
}

describe('camera lifecycle', () => {
  function delayModelDownload() {
    let finish!: (saved: boolean) => void
    const download = new Promise<boolean>(resolve => { finish = resolve })
    vi.spyOn(assets, 'latestVisionDownload').mockReturnValue(download)
    return finish
  }

  it.each([true, false])('gives a cold download its own deadline before worker startup (saved=%s)', async saved => {
    const c = camera()
    const finish = delayModelDownload()
    const stop = startCamera(c.callbacks)
    await vi.advanceTimersByTimeAsync(35_000)
    expect(c.callbacks.onStatus.mock.calls).toEqual([['loading']])
    expect(c.Worker).not.toHaveBeenCalled()
    expect(c.createBitmap).not.toHaveBeenCalled()
    finish(saved)
    await vi.advanceTimersByTimeAsync(9_000)
    expect(c.Worker).toHaveBeenCalledOnce()
    expect(c.track.stop).not.toHaveBeenCalled()
    c.emit(initialized)
    await c.capture()
    c.emit(measured())
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('live')
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['timeout', 'cancel', 'disconnected'])('releases a cold camera on %s and ignores a late model', async end => {
    const c = camera()
    const finish = delayModelDownload()
    const stop = startCamera(c.callbacks)
    await vi.advanceTimersByTimeAsync(5_000)
    if (end === 'cancel') stop()
    if (end === 'disconnected') c.track.dispatchEvent(new Event('ended'))
    await vi.advanceTimersByTimeAsync(40_000)
    expect(c.track.stop).toHaveBeenCalledOnce()
    if (end === 'cancel') expect(c.callbacks.onStatus.mock.calls).toEqual([['loading']])
    else expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', end === 'timeout' ? 'model' : 'unavailable')
    finish(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(c.Worker).not.toHaveBeenCalled()
    expect(c.createBitmap).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not wait on camera files for a denied camera', async () => {
    const c = camera()
    const finish = delayModelDownload()
    c.getUserMedia.mockRejectedValueOnce(new DOMException('Camera', 'NotAllowedError'))
    startCamera(c.callbacks)
    await vi.advanceTimersByTimeAsync(0)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'denied')
    expect(c.Worker).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    finish(true)
  })

  it('allows a bounded direct model download when the browser previously denied storage', async () => {
    const c = camera()
    vi.spyOn(assets, 'latestVisionDownload').mockResolvedValue(false)
    startCamera(c.callbacks)
    await vi.advanceTimersByTimeAsync(44_999)
    expect(c.Worker).toHaveBeenCalledOnce()
    expect(c.track.stop).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'model')
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(c.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('only hands a mesh to an open drawer, including when it closes during inference', async () => {
    const c = camera()
    let open = false
    const onMesh = vi.fn()
    const stop = await c.ready({ wantsMesh: () => open, onMesh })
    const mesh = { points: new Float32Array(956), aspect: 1.25 }
    await c.capture()
    expect(c.worker.postMessage.mock.calls[0][0]).not.toHaveProperty('mesh')
    c.emit(seed)
    open = true
    vi.advanceTimersByTime(100)
    await c.capture()
    expect(c.worker.postMessage.mock.calls[1][0].mesh).toBe(true)
    c.emit({ ...measured(), mesh })
    expect(onMesh).toHaveBeenCalledWith({ ...topology, ...mesh })
    vi.advanceTimersByTime(100)
    await c.capture()
    open = false
    c.emit({ ...measured(), mesh })
    expect(onMesh.mock.calls).toEqual([[{ ...topology, ...mesh }], [null]])
    expect(c.callbacks.onSample).toHaveBeenCalledTimes(2)
    stop()
  })

  it.each(['lost', 'stale', 'stop'])('clears the mesh on %s', async reason => {
    const c = camera()
    const onMesh = vi.fn()
    const stop = await c.ready({ wantsMesh: () => true, onMesh })
    await c.capture()
    const mesh = { points: new Float32Array(956), aspect: 1.25 }
    c.emit({ ...measured(), mesh })
    if (reason === 'lost') {
      vi.advanceTimersByTime(100)
      await c.capture()
      c.emit(missing)
    } else if (reason === 'stale') {
      vi.advanceTimersByTime(251)
    } else {
      stop()
    }
    expect(onMesh).toHaveBeenLastCalledWith(null)
    stop()
    c.emit({ ...measured(), mesh })
    expect(onMesh).toHaveBeenCalledTimes(2)
  })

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

  it('parks the same camera and worker across four exercises with a fresh capture clock each time', async () => {
    const c = camera()
    const onMesh = vi.fn()
    const cameraSession = await c.ready({ wantsMesh: () => true, onMesh })
    const mesh = { points: new Float32Array(956), aspect: 1.25 }
    for (let i = 0; i < 4; i++) {
      cameraSession.setStandby(false)
      cameraSession.setStandby(false)
      expect(c.track.enabled).toBe(true)
      expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('loading')
      // A device may restart its media clock after being disabled.
      await c.capture(undefined, 0)
      expect(c.worker.postMessage.mock.calls.at(-1)![0].timestampMs).toBe(performance.now())
      c.emit(seed)
      vi.advanceTimersByTime(100)
      await c.capture(undefined, 0.1)
      c.emit({ ...measured(), mesh })
      expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('live')
      expect(c.callbacks.onSample).toHaveBeenCalledTimes(i + 1)
      expect(onMesh).toHaveBeenLastCalledWith({ ...topology, ...mesh })
      cameraSession.setStandby(true)
      cameraSession.setStandby(true)
      expect(c.track.enabled).toBe(false)
      expect(onMesh).toHaveBeenLastCalledWith(null)
      expect(vi.getTimerCount()).toBe(0)
      vi.advanceTimersByTime(35_000)
      expect(c.track.stop).not.toHaveBeenCalled()
      expect(c.callbacks.onStatus).toHaveBeenCalledTimes((i + 1) * 2)
    }
    expect(c.getUserMedia).toHaveBeenCalledOnce()
    expect(c.Worker).toHaveBeenCalledOnce()
    cameraSession()
    cameraSession.setStandby(false)
    expect(c.track.enabled).toBe(false)
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(c.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('drops pending bitmaps across standby before scheduling a fresh frame', async () => {
    const c = camera()
    const cameraSession = await c.ready()
    const first = c.capture()
    cameraSession.setStandby(true)
    vi.advanceTimersByTime(2_500)
    cameraSession.setStandby(false)
    await first
    expect(c.bitmap.close).toHaveBeenCalledOnce()
    expect(c.worker.postMessage).not.toHaveBeenCalled()
    await c.capture()
    c.emit(measured())
    expect(c.callbacks.onSample).toHaveBeenCalledOnce()
    cameraSession()
  })

  it('rejects cancelled callbacks and frames captured before the new exercise', async () => {
    const c = camera()
    const cameraSession = await c.ready()
    const cancelled = c.video.requestVideoFrameCallback.mock.calls[0][0]
    cameraSession.setStandby(true)
    vi.advanceTimersByTime(500)
    cameraSession.setStandby(false)
    await cancelled(500, { captureTime: 500, mediaTime: 0.5 } as VideoFrameCallbackMetadata)
    c.emit(measured(400))
    await c.capture(499)
    expect(c.createBitmap).not.toHaveBeenCalled()
    expect(c.callbacks.onSample).not.toHaveBeenCalled()
    await c.capture(500)
    expect(c.worker.postMessage.mock.calls[0][0].timestampMs).toBe(500)
    cameraSession()
  })

  it('waits for a real gap even when the video clock jumps forward during reactivation', async () => {
    const c = camera()
    const cameraSession = await c.ready()
    await c.capture()
    c.emit(measured())
    cameraSession.setStandby(true)
    cameraSession.setStandby(false)
    vi.advanceTimersByTime(50)
    await c.capture(undefined, 0)
    vi.advanceTimersByTime(100)
    await c.capture(undefined, 0.5)
    expect(c.worker.postMessage).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(110)
    await c.capture(undefined, 0.6)
    expect(c.worker.postMessage.mock.calls[1][0].timestampMs).toBe(260)
    cameraSession()
  })

  it('re-anchors an inferred media clock that stalled after the first black frame on wake', async () => {
    const c = camera()
    const session = await c.ready()
    await c.capture(undefined, 1)
    c.emit(measured(c.worker.postMessage.mock.calls.at(-1)![0].timestampMs))
    session.setStandby(true)
    vi.advanceTimersByTime(10_000)
    session.setStandby(false)
    vi.advanceTimersByTime(100)
    await c.capture(undefined, 0)
    c.emit(missing)
    // The camera took 700 ms to deliver just 100 ms of media. Discard
    // this late frame and require advancing video before measuring.
    vi.advanceTimersByTime(700)
    await c.capture(undefined, 0.1)
    expect(c.worker.postMessage).toHaveBeenCalledTimes(2)
    await c.capture(undefined, 0.1)
    expect(c.createBitmap).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(100)
    await c.capture(undefined, 0.2)
    expect(c.worker.postMessage.mock.calls.at(-1)![0].timestampMs).toBe(10_900)
    c.emit(seed)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('loading')
    vi.advanceTimersByTime(100)
    await c.capture(undefined, 0.3)
    c.emit(measured(c.worker.postMessage.mock.calls.at(-1)![0].timestampMs))
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('live')
    expect(c.callbacks.onSample).toHaveBeenCalledTimes(2)
    expect(c.callbacks.onSample.mock.calls.at(-1)![0].timestampMs).toBe(11_000)
    expect(c.getUserMedia).toHaveBeenCalledOnce()
    session()
  })

  it('keeps stale explicit timestamps and slow inference out of a reconnecting round', async () => {
    const c = camera()
    const session = await c.ready()
    session.setStandby(true)
    vi.advanceTimersByTime(10_000)
    session.setStandby(false)
    vi.advanceTimersByTime(600)
    await c.capture(10_100, 0.1)
    expect(c.worker.postMessage.mock.calls.at(-1)![0].timestampMs).toBe(10_100)
    c.emit(measured(c.worker.postMessage.mock.calls.at(-1)![0].timestampMs))
    vi.advanceTimersByTime(100)
    await c.capture(10_700, 0.2)
    vi.advanceTimersByTime(300)
    c.emit(measured(c.worker.postMessage.mock.calls.at(-1)![0].timestampMs))
    expect(c.callbacks.onSample).not.toHaveBeenCalled()
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('loading')
    vi.advanceTimersByTime(11_000)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'tracking')
    session()
  })

  it('never turns frozen media into fresh frames or extends the reconnect deadline', async () => {
    const c = camera()
    const session = await c.ready()
    session.setStandby(true)
    vi.advanceTimersByTime(10_000)
    session.setStandby(false)
    await c.capture(undefined, 0)
    c.emit(missing)
    for (let i = 0; i < 11; i++) {
      vi.advanceTimersByTime(1000)
      await c.capture(undefined, 0)
      expect(c.createBitmap).toHaveBeenCalledOnce()
    }
    vi.advanceTimersByTime(1000)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'tracking')
    expect(c.track.stop).toHaveBeenCalledOnce()
  })

  it('ignores a frozen frame on the animation fallback and recovers if video time resets after wake', async () => {
    const c = camera()
    const video = Object.assign(c.video, { currentTime: 2 })
    Reflect.deleteProperty(video, 'requestVideoFrameCallback')
    let callback!: FrameRequestCallback
    const cancel = vi.fn()
    vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => { callback = next; return 42 })
    vi.stubGlobal('cancelAnimationFrame', cancel)
    const cameraSession = await c.ready()
    await callback(performance.now())
    c.emit(measured())
    cameraSession.setStandby(true)
    expect(cancel).toHaveBeenCalledWith(42)
    vi.advanceTimersByTime(1_000)
    cameraSession.setStandby(false)
    await callback(performance.now())
    expect(c.createBitmap).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(500)
    video.currentTime = 2.1
    await callback(performance.now())
    c.emit(missing)
    vi.advanceTimersByTime(100)
    video.currentTime = 0
    await callback(performance.now())
    c.emit(seed)
    vi.advanceTimersByTime(100)
    video.currentTime = 0.1
    await callback(performance.now())
    c.emit(measured())
    expect(c.worker.postMessage.mock.calls.map(([frame]) => frame.timestampMs)).toEqual([0, 1500, 1600, 1700])
    expect(c.callbacks.onStatus.mock.calls).toEqual([['loading'], ['live'], ['loading'], ['live']])
    cameraSession()
  })

  it.each([true, false])('ignores old replies and restarts after an inference that resolves in standby=%s', async inStandby => {
    const c = camera()
    const onMesh = vi.fn()
    const cameraSession = await c.ready({ wantsMesh: () => true, onMesh })
    await c.capture()
    cameraSession.setStandby(true)
    vi.advanceTimersByTime(10)
    if (!inStandby) cameraSession.setStandby(false)
    expect(c.video.requestVideoFrameCallback).toHaveBeenCalledTimes(1)
    c.emit({ ...measured(0), mesh: { points: new Float32Array(956), aspect: 1 } })
    expect(c.callbacks.onSample).not.toHaveBeenCalled()
    expect(onMesh).not.toHaveBeenCalled()
    if (inStandby) cameraSession.setStandby(false)
    vi.advanceTimersByTime(100)
    await c.capture()
    // A very short pause still needs a discontinuity in the detector clock.
    expect(c.worker.postMessage).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(170)
    await c.capture()
    c.emit(seed)
    vi.advanceTimersByTime(100)
    await c.capture()
    c.emit(measured())
    expect(c.callbacks.onStatus.mock.calls).toEqual([['loading'], ['loading'], ['live']])
    expect(c.callbacks.onSample).toHaveBeenCalledOnce()
    cameraSession()
  })

  it('silences pending face loss and allows the camera to warm up when re-enabled', async () => {
    const c = camera()
    const cameraSession = await c.ready()
    await c.capture()
    c.emit(missing)
    cameraSession.setStandby(true)
    vi.advanceTimersByTime(10_000)
    cameraSession.setStandby(false)
    await c.capture()
    c.emit(missing)
    vi.advanceTimersByTime(2_200)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('loading')
    await c.capture()
    c.emit(measured())
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('live')
    vi.advanceTimersByTime(2_251)
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'tracking')
    expect(c.track.stop).toHaveBeenCalledOnce()
  })

  it.each(['ended event', 'silent stop'])('reports a disconnected camera during standby on %s', async reason => {
    const c = camera()
    const cameraSession = await c.ready()
    cameraSession.setStandby(true)
    c.track.readyState = 'ended'
    if (reason === 'ended event') c.track.dispatchEvent(new Event('ended'))
    cameraSession.setStandby(false)
    expect(c.callbacks.onStatus.mock.calls).toEqual([['loading'], ['timed', 'unavailable']])
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('disables a grant that arrives while resting and times out a stalled resume', async () => {
    const c = camera()
    const cameraSession = startCamera(c.callbacks)
    cameraSession.setStandby(true)
    await vi.advanceTimersByTimeAsync(50_000)
    expect(c.track.enabled).toBe(false)
    expect(c.track.stop).not.toHaveBeenCalled()
    expect(c.video.requestVideoFrameCallback).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    cameraSession.setStandby(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(c.track.enabled).toBe(true)
    expect(c.getUserMedia).toHaveBeenCalledOnce()
    c.emit(initialized)
    vi.advanceTimersByTime(12_000)
    expect(c.track.stop).toHaveBeenCalledOnce()
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'tracking')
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
    vi.spyOn(assets, 'latestVisionDownload').mockResolvedValue(true)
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

function demoCamera() {
  const c = camera()
  const video = Object.assign(c.video, {
    src: '', loop: false, load: vi.fn(), currentTime: 0,
    onended: null as (() => void) | null, onerror: null as (() => void) | null,
    canPlayType: vi.fn((_codec: string) => 'probably'),
    removeAttribute: vi.fn((name: string) => { if (name === 'src') video.src = '' }),
  })
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response('clip'))
  vi.stubGlobal('fetch', fetch)
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:demo')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  return { ...c, video, fetch, create, revoke }
}

describe('demo video', () => {
  it('plays a whole, local, silent video without camera APIs and keeps timestamps monotonic across loops', async () => {
    const c = demoCamera()
    vi.stubGlobal('navigator', {})
    const stop = await c.ready({ demo: true })
    const signal = c.fetch.mock.calls[0][1].signal
    expect(c.fetch).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}demo/attention.webm`,
      { mode: 'same-origin', redirect: 'error', signal })
    expect(c.getUserMedia).not.toHaveBeenCalled()
    expect(c.video).toMatchObject({ muted: true, playsInline: true, loop: true, src: 'blob:demo', srcObject: null })
    vi.advanceTimersByTime(100)
    await c.capture(15933, 15.933)
    c.emit(seed)
    vi.advanceTimersByTime(70)
    await c.capture(0, 0)
    expect(c.worker.postMessage.mock.calls.map(([frame]) => frame.timestampMs)).toEqual([100, 170])
    c.emit(measured())
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('live')
    stop()
    stop()
    expect(signal?.aborted).toBe(true)
    expect(c.revoke).toHaveBeenCalledExactlyOnceWith('blob:demo')
    expect(c.video.src).toBe('')
    expect(c.video.pause).toHaveBeenCalledOnce()
    expect(c.video.load).toHaveBeenCalledOnce()
    expect(c.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('skips a frozen demo frame and resumes at the loop boundary on the animation frame fallback', async () => {
    const c = demoCamera()
    Reflect.deleteProperty(c.video, 'requestVideoFrameCallback')
    let callback!: FrameRequestCallback
    const cancel = vi.fn()
    vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => { callback = next; return 42 })
    vi.stubGlobal('cancelAnimationFrame', cancel)
    const stop = await c.ready({ demo: true })
    c.video.currentTime = 15.9
    await callback(performance.now())
    c.emit(seed)
    vi.advanceTimersByTime(80)
    await callback(performance.now())
    expect(c.createBitmap).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(80)
    c.video.currentTime = 0
    await callback(performance.now())
    expect(c.worker.postMessage.mock.calls.map(([frame]) => frame.timestampMs)).toEqual([0, 160])
    c.emit(measured())
    stop()
    expect(cancel).toHaveBeenCalledWith(42)
    expect(c.revoke).toHaveBeenCalledOnce()
  })

  it.each(['onended', 'onerror'] as const)('closes a failed demo on %s and uses timed mode', async event => {
    const c = demoCamera()
    const stop = await c.ready({ demo: true })
    c.video[event]?.()
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'unavailable')
    expect(c.getUserMedia).not.toHaveBeenCalled()
    expect(c.worker.terminate).toHaveBeenCalledOnce()
    expect(c.video.src).toBe('')
    expect(c.video[event]).toBeNull()
    stop()
    expect(c.revoke).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('uses the other codec when a browser reports support but rejects playback', async () => {
    const c = demoCamera()
    c.video.play.mockRejectedValueOnce(new DOMException('Unsupported format', 'NotSupportedError'))
    const stop = await c.ready({ demo: true })
    expect(c.getUserMedia).not.toHaveBeenCalled()
    expect(c.fetch.mock.calls[1][0]).toBe(`${import.meta.env.BASE_URL}demo/attention.mp4`)
    expect(c.revoke).toHaveBeenCalledOnce()
    expect(c.Worker).toHaveBeenCalledOnce()
    stop()
    expect(c.revoke).toHaveBeenCalledTimes(2)
  })

  it('uses timed mode without a permission request if no complete clip is available', async () => {
    const c = demoCamera()
    c.video.canPlayType.mockImplementation(mime => mime.includes('mp4') ? 'probably' : '')
    c.fetch.mockResolvedValue(new Response('partial', { status: 206 }))
    startCamera({ ...c.callbacks, demo: true })
    await vi.advanceTimersByTimeAsync(0)
    expect(c.getUserMedia).not.toHaveBeenCalled()
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'unavailable')
    expect(c.fetch).toHaveBeenCalledOnce()
    expect(c.create).not.toHaveBeenCalled()
    expect(c.Worker).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('aborts an in-progress download and discards its late response', async () => {
    const c = demoCamera()
    let finish!: (r: Response) => void
    c.fetch.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const stop = startCamera({ ...c.callbacks, demo: true })
    stop()
    expect(c.fetch.mock.calls[0][1].signal?.aborted).toBe(true)
    finish(new Response('late'))
    await vi.advanceTimersByTimeAsync(0)
    expect(c.getUserMedia).not.toHaveBeenCalled()
    expect(c.create).not.toHaveBeenCalled()
    expect(c.video.play).not.toHaveBeenCalled()
    expect(c.Worker).not.toHaveBeenCalled()
    expect(c.callbacks.onStatus.mock.calls).toEqual([['loading']])
  })

  it('detaches a pending player on timeout and ignores late playback', async () => {
    const c = demoCamera()
    let finish!: () => void
    c.video.play.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    startCamera({ ...c.callbacks, demo: true })
    await vi.advanceTimersByTimeAsync(0)
    expect(c.video.src).toBe('blob:demo')
    vi.advanceTimersByTime(12_000)
    finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(c.video.src).toBe('')
    expect(c.revoke).toHaveBeenCalledOnce()
    expect(c.Worker).not.toHaveBeenCalled()
    expect(c.callbacks.onStatus).toHaveBeenLastCalledWith('timed', 'unavailable')
    expect(vi.getTimerCount()).toBe(0)
  })
})
