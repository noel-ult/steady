import { afterEach, describe, expect, it, vi } from 'vitest'
import * as assets from '../src/vision/assets'
import { startExamplePlayer } from '../src/vision/examplePlayer'
import type { FaceReply, FrameRequest } from '../src/vision/face.worker'

const ready = { type: 'ready', lines: new Uint16Array([2, 4]), outline: new Uint16Array([6, 8]) } as const
const seed: FaceReply = { type: 'result', tracked: true, sample: null }
const mesh = { aspect: 1.25, points: new Float32Array(956) }
function measured(timestampMs: number) {
  return {
    type: 'result', tracked: true, mesh,
    sample: {
      timestampMs, yawDeg: 8, pitchDeg: 1, smoothedYawDeg: 4, smoothedPitchDeg: 0.5, swayDeg: 1,
      yawSpeedDps: 1, totalSpeedDps: 5, filteredSpeedDps: 3,
    },
  } satisfies FaceReply
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const advance = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
const bitmap = (width: number, height: number) => ({ width, height, close: vi.fn() })

function player() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  const download = vi.spyOn(assets, 'latestVisionDownload').mockResolvedValue(true)
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => new Response('local sheet'))
  const sheet = bitmap(1800, 1440)
  const crop = bitmap(360, 288)
  const createBitmap = vi.fn(async (image: unknown, ..._crop: number[]) => image === sheet ? crop : sheet)
  const getUserMedia = vi.fn()
  const worker = {
    postMessage: vi.fn<(_: FrameRequest, transfer: Transferable[]) => void>(),
    terminate: vi.fn(), onerror: vi.fn(), onmessageerror: vi.fn(),
    onmessage: (_event: { data: FaceReply }) => {},
  }
  const Worker = vi.fn(class { constructor() { return worker } })
  vi.stubGlobal('Worker', Worker)
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('createImageBitmap', createBitmap)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })

  const onError = vi.fn()
  const onFrame = vi.fn<Parameters<typeof startExamplePlayer>[0]['onFrame']>(() => true)
  const poseAt = vi.fn((ms: number) => ({ yaw: ms < 100 ? 0 : ms < 200 ? -15 : 15, pitch: 0 }))
  const emit = (data: FaceReply) => worker.onmessage({ data })
  const playback = startExamplePlayer({ poseAt, onError, onFrame })
  async function initialize() {
    await advance()
    emit(ready)
    await advance()
  }
  return {
    ...playback, initialize, emit, onError, onFrame, poseAt, getUserMedia, createBitmap,
    fetch, sheet, crop, Worker, worker, download,
  }
}

describe('local two-target example player', () => {
  it('renders each tile into a standalone bitmap before transfer in browsers with OffscreenCanvas', async () => {
    const drawImage = vi.fn()
    const sent = [bitmap(360, 288), bitmap(360, 288), bitmap(360, 288)]
    let count = 0
    const dimensions: number[][] = []
    vi.stubGlobal('OffscreenCanvas', class {
      constructor(w: number, h: number) { dimensions.push([w, h]) }
      getContext() { return { drawImage, canvas: this } }
      transferToImageBitmap() { return sent[count++] }
    })
    const p = player()
    await p.initialize()
    p.emit(seed)
    await advance(100)
    p.emit(measured(100))
    await advance(100)
    expect(dimensions).toEqual([[360, 288]])
    expect(p.createBitmap).toHaveBeenCalledOnce()
    expect(drawImage.mock.calls).toEqual([[0, 0], [0, 864], [1080, 0]]
      .map(([x, y]) => [p.sheet, x, y, 360, 288, 0, 0, 360, 288]))
    expect(p.worker.postMessage.mock.calls).toEqual(sent.map((image, i) =>
      [{ bitmap: image, timestampMs: 100 * i, mesh: true }, [image]]))
    p.stop()
    expect(p.sheet.close).toHaveBeenCalledOnce()
    for (const frame of sent) expect(frame.close).not.toHaveBeenCalled()
  })

  it('sends mirrored crops to the face worker and presents measured data on the source clock', async () => {
    const p = player()
    await p.initialize()
    expect(p.fetch).toHaveBeenCalledExactlyOnceWith(import.meta.env.BASE_URL + 'coach/poses.webp', {
      mode: 'same-origin', redirect: 'error', signal: expect.any(AbortSignal),
    })
    expect(p.Worker).toHaveBeenCalledExactlyOnceWith(expect.any(URL), { type: 'module' })
    expect(p.createBitmap).toHaveBeenLastCalledWith(p.sheet, 0, 0, 360, 288)
    expect(p.worker.postMessage).toHaveBeenCalledExactlyOnceWith({ bitmap: p.crop, timestampMs: 0, mesh: true }, [p.crop])
    await advance(725)
    expect(p.worker.postMessage).toHaveBeenCalledTimes(1)
    p.emit(seed)
    expect(p.onFrame).toHaveBeenCalledExactlyOnceWith(0, null, null)
    await advance()
    expect(p.createBitmap).toHaveBeenLastCalledWith(p.sheet, 0, 864, 360, 288)
    const frame = measured(100)
    p.emit(frame)
    expect(p.onFrame).toHaveBeenLastCalledWith(100, frame.sample, { lines: ready.lines, outline: ready.outline, ...mesh })
    await advance(99)
    expect(p.worker.postMessage).toHaveBeenCalledTimes(2)
    await advance(1)
    expect(p.createBitmap).toHaveBeenLastCalledWith(p.sheet, 1080, 0, 360, 288)
    expect(p.worker.postMessage.mock.calls.map(([request]) => request.timestampMs)).toEqual([0, 100, 200])
    p.onFrame.mockReturnValueOnce(false)
    p.emit({ type: 'result', tracked: false, sample: null })
    expect(p.onFrame).toHaveBeenLastCalledWith(200, null, null)
    expect(p.getUserMedia).not.toHaveBeenCalled()
    expect(p.worker.terminate).toHaveBeenCalledOnce()
    expect(p.sheet.close).toHaveBeenCalledOnce()
    expect(p.crop.close).not.toHaveBeenCalled() // transferred, closed by worker
    expect(p.onError).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('holds a worker reply while paused and resumes once without skipping or rushing the next frame', async () => {
    const p = player()
    p.pause()
    await p.initialize()
    expect(p.worker.postMessage).not.toHaveBeenCalled()
    p.resume()
    await advance()
    p.pause()
    p.emit(seed)
    await advance(60_000)
    expect(p.onFrame).not.toHaveBeenCalled()
    expect(p.worker.postMessage).toHaveBeenCalledOnce()
    p.resume()
    p.resume()
    expect(p.onFrame).toHaveBeenCalledExactlyOnceWith(0, null, null)
    await advance(99)
    expect(p.worker.postMessage).toHaveBeenCalledOnce()
    await advance(1)
    p.emit(measured(100))
    p.pause()
    await advance(60_000)
    expect(p.worker.postMessage).toHaveBeenCalledTimes(2)
    p.resume()
    await advance(100)
    expect(p.worker.postMessage.mock.calls.map(([request]) => request.timestampMs)).toEqual([0, 100, 200])
    p.stop()
    p.emit(measured(200))
    p.resume()
    expect(p.onFrame).toHaveBeenCalledTimes(2)
    expect(p.onError).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('closes a crop decoded during pause and uses the same source frame after resume', async () => {
    const p = player()
    await advance()
    p.emit(ready)
    p.pause()
    await advance()
    expect(p.crop.close).toHaveBeenCalledOnce()
    expect(p.worker.postMessage).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    p.resume()
    await advance()
    expect(p.poseAt.mock.calls).toEqual([[0], [0]])
    expect(p.worker.postMessage).toHaveBeenCalledOnce()
    p.stop()
  })

  it('does not accelerate the clock when pause and resume happen within one tick', async () => {
    const p = player()
    await p.initialize()
    p.emit(seed)
    await advance(20)
    p.pause()
    await advance(20)
    p.resume()
    await advance(59)
    expect(p.worker.postMessage).toHaveBeenCalledOnce()
    await advance(1)
    expect(p.worker.postMessage.mock.calls.map(([request]) => request.timestampMs)).toEqual([0, 100])
    p.stop()
  })

  it('does no work if unmounted immediately', async () => {
    const p = player()
    p.stop()
    await advance()
    expect(p.fetch).not.toHaveBeenCalled()
    expect(p.download).not.toHaveBeenCalled()
    expect(p.Worker).not.toHaveBeenCalled()
    expect(p.onError).not.toHaveBeenCalled()
  })

  it('shares a cold download, aborts the sheet request and ignores late completion', async () => {
    const p = player()
    let finish!: (cached: boolean) => void
    p.download.mockReturnValue(new Promise(resolve => { finish = resolve }))
    await advance(30_000)
    expect(p.Worker).not.toHaveBeenCalled()
    p.stop()
    expect(p.fetch.mock.calls[0][1].signal?.aborted).toBe(true)
    finish(true)
    await advance()
    expect(p.Worker).not.toHaveBeenCalled()
    expect(p.createBitmap).not.toHaveBeenCalled()
    expect(p.onError).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['Worker', 'createImageBitmap', 'sheet'])('fails without a camera fallback when %s is unavailable', async feature => {
    const p = player()
    if (feature === 'sheet') p.fetch.mockResolvedValueOnce(new Response('', { status: 404 }))
    else vi.stubGlobal(feature, undefined)
    await advance()
    expect(p.onError).toHaveBeenCalledOnce()
    expect(p.getUserMedia).not.toHaveBeenCalled()
    expect(p.Worker).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('allows a cold worker time to fetch uncached files then ends a stalled startup', async () => {
    const p = player()
    p.download.mockResolvedValueOnce(false)
    await advance(44_999)
    expect(p.Worker).toHaveBeenCalledOnce()
    expect(p.onError).not.toHaveBeenCalled()
    await advance(1)
    expect(p.onError).toHaveBeenCalledOnce()
    expect(p.worker.terminate).toHaveBeenCalledOnce()
    expect(p.sheet.close).toHaveBeenCalledOnce()
  })

  it.each(['sheet', 'crop'])('closes a late %s bitmap when stopped during decode', async phase => {
    const p = player()
    if (phase === 'crop') await advance()
    let finish!: (value: typeof p.sheet) => void
    p.createBitmap.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    if (phase === 'crop') p.emit(ready)
    await advance()
    p.stop()
    const late = bitmap(360, 288)
    finish(late)
    await advance()
    expect(late.close).toHaveBeenCalledOnce()
    expect(p.worker.postMessage).not.toHaveBeenCalled()
    expect(p.onError).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['worker', 'model', 'transfer', 'initialization stall', 'inference stall'])('fails once on %s', async reason => {
    const p = player()
    if (reason === 'transfer') p.worker.postMessage.mockImplementation(() => { throw Error() })
    if (reason === 'initialization stall') await advance()
    else await p.initialize()
    if (reason === 'worker') p.worker.onerror()
    if (reason === 'model') p.emit({ type: 'error' })
    await advance(12_000)
    if (reason === 'transfer') expect(p.crop.close).toHaveBeenCalledOnce()
    p.stop()
    p.emit(seed)
    p.worker.onmessageerror()
    expect(p.onFrame).not.toHaveBeenCalled()
    expect(p.onError).toHaveBeenCalledOnce()
    expect(p.sheet.close).toHaveBeenCalledOnce()
    expect(p.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('never presents a worker result under a different source time', async () => {
    const p = player()
    await p.initialize()
    p.emit(seed)
    await advance(100)
    p.emit(measured(200))
    expect(p.onFrame).toHaveBeenCalledExactlyOnceWith(0, null, null)
    expect(p.onError).toHaveBeenCalledOnce()
    expect(p.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stops at the source limit even if the consumer keeps requesting frames', async () => {
    const p = player()
    await p.initialize()
    for (let ms = 0; ms <= 20_000; ms += 100) {
      p.emit(ms ? measured(ms) : seed)
      await advance(100)
    }
    expect(p.worker.postMessage).toHaveBeenCalledTimes(201)
    expect(p.onFrame.mock.calls.at(-1)?.[0]).toBe(20_000)
    expect(p.worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })
})
