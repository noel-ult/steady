import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createAudio } from '../src/accessibility/audio'

class FakeSource {
  onended: (() => void) | null = null
  connect = vi.fn()
  disconnect = vi.fn()
  start = vi.fn()
  stop = vi.fn()
}

function setup() {
  const doc = Object.assign(new EventTarget(), { hidden: false })
  const page = new EventTarget()
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', page)
  const sources: FakeSource[] = []
  const output = {
    state: 'suspended',
    resume: vi.fn(async () => { output.state = 'running' }),
    close: vi.fn(async () => { output.state = 'closed' }),
    decodeAudioData: vi.fn(async () => ({ duration: 2 })),
    createBufferSource: vi.fn(() => {
      const source = new FakeSource()
      sources.push(source)
      return source
    }),
  }
  const makeOutput = vi.fn(function () { return output })
  vi.stubGlobal('AudioContext', makeOutput)
  const get = vi.fn(async (_url: string, _init: RequestInit) => new Response('mp3'))
  vi.stubGlobal('fetch', get)
  const speaking = vi.fn()
  const error = vi.fn()
  const audio = createAudio(speaking, error)
  return { audio, doc, page, get, output, makeOutput, sources, speaking, error }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const flush = () => vi.advanceTimersByTimeAsync(0)

it('resumes in the click handler and speaks a queue with no microphone gap', async () => {
  const { audio, makeOutput, output, get, sources, speaking, error } = setup()
  expect(makeOutput).not.toHaveBeenCalled()
  audio.unlock()
  expect(output.resume).toHaveBeenCalledOnce()
  expect(get).not.toHaveBeenCalled()
  audio.play('ml-IN', 'unwell', 'urgent')
  expect(speaking.mock.calls).toEqual([[true]])
  await flush()
  const base = import.meta.env.BASE_URL + 'audio/'
  expect(get).toHaveBeenCalledWith(base + 'ml-IN/unwell.mp3', {
    mode: 'same-origin', signal: expect.any(AbortSignal),
  })
  expect(sources[0].start).toHaveBeenCalledOnce()
  sources[0].onended?.()
  await flush()
  expect(get.mock.calls[1][0]).toBe(base + 'ml-IN/urgent.mp3')
  expect(speaking.mock.calls).toEqual([[true]])
  sources[1].onended?.()
  expect(speaking.mock.calls).toEqual([[true], [false]])

  audio.play('ml-IN', 'unwell')
  await flush()
  expect(sources[2].start).toHaveBeenCalledOnce()
  expect(output.decodeAudioData).toHaveBeenCalledTimes(2)
  audio.play('en-IN', 'unwell')
  await flush()
  expect(get.mock.calls[2][0]).toBe(base + 'en-IN/unwell.mp3')
  expect(output.decodeAudioData).toHaveBeenCalledTimes(3)
  expect(error).not.toHaveBeenCalled()
  audio.dispose()
})

it('aborts stale requests and ignores late decode and ended callbacks', async () => {
  const { audio, get, output, sources, speaking, error } = setup()
  let finishDecode!: (clip: { duration: number }) => void
  output.decodeAudioData.mockImplementationOnce(() => new Promise(resolve => { finishDecode = resolve }))
  audio.play('en-IN', 'home')
  await flush()
  audio.play('en-IN', 'feet', 'settle')
  await flush()
  expect(get.mock.calls[0][1].signal?.aborted).toBe(true)
  finishDecode({ duration: 2 })
  await flush()
  expect(sources).toHaveLength(1)
  const oldEnd = sources[0].onended
  audio.play('en-IN', 'unwell')
  expect(sources[0].stop).toHaveBeenCalledOnce()
  expect(sources[0].disconnect).toHaveBeenCalledOnce()
  await flush()
  oldEnd?.()
  await flush()
  expect(sources).toHaveLength(2)
  expect(get).toHaveBeenCalledTimes(3)
  expect(speaking.mock.calls).toEqual([[true]])
  sources[1].onended?.()
  expect(speaking.mock.calls).toEqual([[true], [false]])
  expect(error).not.toHaveBeenCalled()
  audio.dispose()
})

it('leaves no pending speech or errors after stop, page hide or disposal', async () => {
  const { audio, doc, page, output, get, sources, speaking, error } = setup()
  let reject!: (reason: Error) => void
  get.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
  audio.play('en-IN', 'home')
  await flush()
  audio.stop()
  audio.stop()
  reject(new Error('late'))
  await flush()
  expect(speaking.mock.calls).toEqual([[true], [false]])

  audio.play('en-IN', 'home')
  await flush()
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  expect(sources[0].stop).toHaveBeenCalledOnce()
  audio.play('en-IN', 'rest')
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  await flush()
  expect(sources).toHaveLength(1)
  audio.play('en-IN', 'rest')
  await flush()
  page.dispatchEvent(new Event('pagehide'))
  expect(sources[1].stop).toHaveBeenCalledOnce()
  audio.dispose()
  audio.dispose()
  audio.unlock()
  audio.play('en-IN', 'focus')
  await vi.runAllTimersAsync()
  expect(output.close).toHaveBeenCalledOnce()
  expect(speaking.mock.calls).toEqual([[true], [false], [true], [false], [true], [false]])
  expect(error).not.toHaveBeenCalled()
})

it('reports bad files, failed decoding or failed resume and permits a retry', async () => {
  const { audio, get, output, sources, speaking, error } = setup()
  output.resume.mockRejectedValueOnce(new Error('blocked'))
  get.mockResolvedValueOnce(new Response('', { status: 404 }))
  get.mockResolvedValueOnce(new Response('', { status: 206 }))
  output.decodeAudioData.mockRejectedValueOnce(new Error('invalid'))
  for (let i = 1; i <= 4; i++) {
    audio.play('en-IN', 'focus', 'rest')
    await flush()
    expect(speaking).toHaveBeenLastCalledWith(false)
    expect(error).toHaveBeenCalledTimes(i)
    expect(sources).toHaveLength(0)
  }
  audio.play('en-IN', 'focus')
  await flush()
  expect(sources[0].start).toHaveBeenCalledOnce()
  audio.dispose()
  expect(speaking).toHaveBeenLastCalledWith(false)
})

it('releases the microphone gate if resume or playback never completes', async () => {
  const { audio, output, speaking, sources, error } = setup()
  output.resume.mockReturnValueOnce(new Promise(() => {}))
  audio.play('en-IN', 'home')
  await vi.advanceTimersByTimeAsync(15_000)
  expect(speaking).toHaveBeenLastCalledWith(false)
  audio.play('en-IN', 'home')
  await vi.advanceTimersByTimeAsync(15_000)
  expect(sources[0].stop).toHaveBeenCalledOnce()
  expect(speaking.mock.calls).toEqual([[true], [false], [true], [false]])
  expect(error).toHaveBeenCalledTimes(2)
  audio.dispose()
})

it('releases a failed source and ignores stale unlock errors', async () => {
  const { audio, output, error, speaking } = setup()
  const failed = new FakeSource()
  failed.start.mockImplementation(() => { throw new Error('start failed') })
  output.createBufferSource.mockReturnValueOnce(failed)
  output.resume.mockRejectedValueOnce(new Error('superseded'))
  audio.unlock()
  audio.play('en-IN', 'home')
  await flush()
  expect(failed.disconnect).toHaveBeenCalledOnce()
  expect(error).toHaveBeenCalledOnce()
  expect(speaking.mock.calls).toEqual([[true], [false]])
  audio.dispose()
})
