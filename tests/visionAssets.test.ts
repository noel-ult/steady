import { afterEach, expect, it, vi } from 'vitest'
import { latestVisionDownload, preloadVision, saveVisionLoader, visionAssets } from '../src/vision/assets'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function storage() {
  vi.stubGlobal('self', { location: { origin: 'https://steady.test' } })
  const entries = new Map<string, Response>()
  const cache = {
    match: vi.fn(async (key: string) => entries.get(key)),
    put: vi.fn(async (key: string, response: Response) => { entries.set(key, response) }),
  }
  const open = vi.fn(async () => cache)
  vi.stubGlobal('caches', { open })
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => new Response('camera file'))
  vi.stubGlobal('fetch', fetch)
  return { open, entries, fetch }
}

it('joins camera downloads, keeps partial successes and retries only missing assets', async () => {
  const { open, entries, fetch } = storage()
  const { model, binary, loader } = visionAssets()
  fetch.mockResolvedValueOnce(new Response('partial', { status: 206 }))
  const first = preloadVision()
  expect(preloadVision()).toBe(first)
  expect(latestVisionDownload()).toBe(first)
  expect(await first).toBe(false)
  expect(await latestVisionDownload()).toBe(false)
  expect(open).toHaveBeenCalledExactlyOnceWith('steady-vision-v1')
  expect([...entries.keys()]).toEqual([binary])
  expect(await preloadVision()).toBe(true)
  expect(await latestVisionDownload()).toBe(true)
  expect(await saveVisionLoader()).toBe(true)
  expect(await preloadVision()).toBe(true)
  expect(await saveVisionLoader()).toBe(true)
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([model, binary, model, loader])
  for (const [url, options] of fetch.mock.calls) {
    expect(new URL(url).origin).toBe('https://steady.test')
    expect(options).toMatchObject({ mode: 'same-origin', redirect: 'error' })
  }
  expect(fetch.mock.calls.at(-1)?.[1].cache).toBe('force-cache')
})

it('lets an online camera proceed if Cache Storage is unavailable', async () => {
  const { open, fetch } = storage()
  open.mockRejectedValueOnce(new DOMException('Storage denied', 'SecurityError'))
  expect(await preloadVision()).toBe(false)
  expect(await latestVisionDownload()).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
})

it('aborts a stalled background download independently of the camera', async () => {
  vi.useFakeTimers()
  const { fetch } = storage()
  fetch.mockImplementation((_url, { signal }) => new Promise<Response>((_, reject) => {
    signal!.addEventListener('abort', () => reject(new Error('Aborted')))
  }))
  const pending = preloadVision()
  await vi.advanceTimersByTimeAsync(90_000)
  expect(await pending).toBe(false)
  expect(await latestVisionDownload()).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
})
