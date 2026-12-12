import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createAudio } from '../src/accessibility/audio'

class FakeSource {
  buffer?: { duration: number }
  onended: (() => void) | null = null
  connect = vi.fn()
  disconnect = vi.fn()
  start = vi.fn()
  stop = vi.fn()
}

function setup(canStart?: Parameters<typeof createAudio>[2]) {
  const doc = Object.assign(new EventTarget(), { hidden: false })
  const page = new EventTarget()
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', page)
  const sources: FakeSource[] = []
  const output = {
    state: 'suspended',
    resume: vi.fn(async () => { output.state = 'running' }),
    close: vi.fn(async () => { output.state = 'closed' }),
    decodeAudioData: vi.fn(async (_bytes: ArrayBuffer) => ({ duration: 2 })),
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
  const audio = createAudio(speaking, error, canStart)
  return { audio, doc, page, get, output, makeOutput, sources, speaking, error }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const flush = () => vi.advanceTimersByTimeAsync(0)

function synthesis(...locales: string[]) {
  const voices = locales.map(lang => ({ lang, localService: true }))
  const synth = Object.assign(new EventTarget(), {
    getVoices: vi.fn(() => voices),
    speak: vi.fn((_line: SpeechSynthesisUtterance) => {}),
    cancel: vi.fn(),
  })
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} })
  return { synth, voices, line: (index = 0) => synth.speak.mock.calls[index][0] }
}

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

it.each(['during opening', 'during warning', 'after warning', 'on reload'])(
  'plays the rest prompt after one uninterrupted warning %s', async when => {
    const { audio, sources, get, speaking } = setup()
    if (when !== 'on reload') audio.play('ml-IN', 'unwell', 'urgent')
    await flush()
    if (when === 'during warning' || when === 'after warning') {
      sources[0].onended?.()
      await flush()
    }
    if (when === 'after warning') sources[1].onended?.()
    audio.restAfterWarning('ml-IN')
    await flush()
    for (const node of sources) {
      expect(node.stop).not.toHaveBeenCalled()
      node.onended?.()
      await flush()
    }
    const expected = ['urgent.mp3', 'quietRest.mp3']
    if (when !== 'on reload') expected.unshift('unwell.mp3')
    expect(get.mock.calls.map(([path]) => path.split('/').at(-1))).toEqual(expected)
    expect(sources).toHaveLength(expected.length)
    expect(speaking).toHaveBeenLastCalledWith(false)
    audio.dispose()
  })

it('stops pending rest instructions immediately on leaving help', async () => {
  const { audio, sources, get } = setup()
  audio.play('en-IN', 'unwell', 'urgent')
  audio.restAfterWarning('en-IN')
  await flush()
  const ended = sources[0].onended
  audio.stop()
  ended?.()
  await flush()
  expect(sources[0].stop).toHaveBeenCalledOnce()
  expect(get).toHaveBeenCalledTimes(1)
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

it('guards duplicate cues for 1.5 seconds, keeping new instructions and help immediate', async () => {
  const { audio, sources, get, speaking } = setup()
  const { synth } = synthesis('en-IN')
  audio.play('en-IN', 'choose')
  audio.play('en-IN', 'choose')
  await flush()
  expect(get).toHaveBeenCalledOnce()
  sources[0].onended?.()
  await vi.advanceTimersByTimeAsync(1499)
  audio.play('en-IN', 'choose')
  await flush()
  expect(sources).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1)
  audio.play('en-IN', 'choose')
  await flush()
  expect(sources).toHaveLength(2)
  audio.play('en-IN', 'water')
  await flush()
  audio.play('en-IN', 'unwell')
  await flush()
  expect(sources).toHaveLength(4)
  expect(get.mock.calls.at(-1)?.[0]).toMatch(/en-IN\/unwell\.mp3$/)
  expect(speaking.mock.calls).toEqual([[true], [false], [true]])
  expect(synth.getVoices).not.toHaveBeenCalled()
  audio.dispose()
})

for (const group of [
  ['gettingUp', 'rolling', 'unsure'],
  ['coachTurn', 'coachNod'],
  ['vorIntro', 'shiftIntro'],
  ['watchTurn', 'watchNod', 'shiftExample', 'highLowExample'],
  ['targetCheck', 'shiftCheck', 'newLetter', 'newPictures'],
  ['guide', 'shiftGuide', 'setReady'],
  ['pickSkills', 'seatedIntro'],
  ['toesCue', 'heelsCue', 'handsCue'],
  ['seatedReview', 'seatedEnd'],
  ['complete', 'vorStop', 'shiftStop'],
  ['clarity', 'vorCheck', 'shiftReview', 'shiftCameraReview'],
  ['findCentre', 'sunEyes', 'sunHead', 'leafEyes', 'leafHead', 'sunHigh', 'leafLow', 'smallTurn', 'smallNod', 'returnCentre', 'otherWay', 'bothWays',
    'restHead', 'otherTurn', 'otherNod', 'comfortablePace'],
] as const) {
  for (const cue of group) {
    it('fetches a complete fixed group and only plays ' + cue, async () => {
      const { audio, get, output, sources } = setup()
      for (const locale of ['en-IN', 'ml-IN'] as const) {
        const urls = group.map(name => import.meta.env.BASE_URL + 'audio/' + locale + '/' + name + '.mp3')
        get.mockClear()
        get.mockImplementation(async url => new Response(String(urls.indexOf(url) + 1)))
        output.decodeAudioData.mockImplementation(async data => ({duration: Number(new TextDecoder().decode(data))}))
        const count = sources.length
        audio.play(locale, cue)
        await flush()
        expect(get.mock.calls.map(([url])=>url)).toEqual(urls)
        expect(sources).toHaveLength(count + 1)
        expect(sources[count].buffer?.duration).toBe(group.findIndex(name => name === cue) + 1)
        sources[count].onended?.()
      }
      audio.dispose()
    })
  }
}

for (const [cue, age, expiry] of [
  ['leafHead', 200, 551], ['toesCue', 2000, 2500], ['heelsCue', 2450, 2500], ['handsCue', 100, 2500],
  ['highLowExample', 550, 600], ['watchTurn', 1200, 1600],
  ['sunHigh', 200, 551], ['leafLow', 200, 551],
  ['coachTurn', 2000, 2501], ['coachNod', 2000, 2501], ['otherTurn', 2000, 2501], ['otherNod', 2000, 2501],
  ['findCentre', 1200, 1501], ['smallTurn', 1200, 1501], ['smallNod', 1200, 1501],
  ['returnCentre', 1200, 1501], ['otherWay', 1200, 1501], ['bothWays', 1200, 1501],
] as const) {
  it.each(['file', 'fallback'])('checks the current step again before ' + cue + ' %s playback', async route => {
    // The language or sound changed after the step began. The request
    // timeout alone is insufficient because it starts at the later tap.
    const delay = expiry - age
    const guard = vi.fn(() => age + performance.now() < expiry)
    const { audio, get, sources, speaking, error } = setup(guard)
    const { synth } = synthesis('en-IN')
    get.mockImplementation(async url => {
      if (url.endsWith('/' + cue + '.mp3')) {
        await new Promise(resolve => setTimeout(resolve, delay))
        if (route === 'fallback') throw new Error('offline')
      }
      return new Response('mp3')
    })
    audio.play('en-IN', cue)
    await vi.advanceTimersByTimeAsync(delay)
    expect(guard).toHaveBeenCalledWith(cue)
    expect(synth.speak).not.toHaveBeenCalled()
    expect(sources).toHaveLength(0)
    expect(speaking.mock.calls).toEqual([[true], [false]])
    expect(error).not.toHaveBeenCalled()
    audio.play('en-IN', 'restHead')
    await flush()
    expect(sources[0].start).toHaveBeenCalledOnce()
    audio.dispose()
  })
}

it.each([
  ['sunEyes', 551], ['toesCue', 2500], ['highLowExample', 600], ['watchNod', 1600],
  ['coachNod', 2501], ['otherTurn', 2501], ['smallNod', 1501], ['returnCentre', 1501],
] as const)(
  'restores voice commands promptly if the %s recording stalls', async (cue, expiry) => {
    const { audio, get, speaking, sources, error } = setup()
    const { synth } = synthesis('en-IN')
    get.mockImplementation(async () => {
      await new Promise(resolve => setTimeout(resolve, 8000))
      return new Response('mp3')
    })
    audio.play('en-IN', cue)
    await vi.advanceTimersByTimeAsync(expiry - 1)
    expect(speaking.mock.calls).toEqual([[true]])
    await vi.advanceTimersByTimeAsync(1)
    expect(speaking.mock.calls).toEqual([[true], [false]])
    expect(get.mock.calls.every(([, opts]) => opts.signal?.aborted)).toBe(true)
    await vi.advanceTimersByTimeAsync(8000)
    expect(synth.speak).not.toHaveBeenCalled()
    expect(sources).toHaveLength(0)
    expect(error).not.toHaveBeenCalled()
    audio.dispose()
  },
)

it('never applies movement expiry to help, rest, caution, or general narration', async () => {
  const guard = vi.fn(() => false)
  const { audio, sources, error } = setup(guard)
  for (const cue of ['home', 'unwell', 'urgent', 'quietRest', 'restHead', 'slower', 'comfortablePace',
    'vorStop', 'shiftStop', 'seatedReview', 'seatedEnd', 'afterRise'] as const) {
    const index = sources.length
    audio.play('en-IN', cue)
    await flush()
    expect(sources[index].start).toHaveBeenCalledOnce()
    sources[index].onended?.()
  }
  expect(guard).not.toHaveBeenCalled()
  expect(error).not.toHaveBeenCalled()
  audio.dispose()
})

it('uses a ready local voice for a missing movement clip but never waits through the next step', async () => {
  const { audio, get, speaking, error } = setup()
  const { synth, voices, line } = synthesis('ml-IN')
  get.mockRejectedValue(new Error('offline'))
  audio.play('ml-IN', 'sunEyes')
  await flush()
  expect(line().text).toContain('സൂര്യനിലേക്ക്')
  voices.length = 0
  audio.play('ml-IN', 'sunHead')
  await flush()
  expect(synth.cancel).toHaveBeenCalledOnce()
  expect(error).toHaveBeenCalledOnce()
  expect(speaking).toHaveBeenLastCalledWith(false)
  await vi.advanceTimersByTimeAsync(650)
  voices.push({ lang: 'ml-IN', localService: true })
  synth.dispatchEvent(new Event('voiceschanged'))
  expect(synth.speak).toHaveBeenCalledOnce()
  audio.dispose()
})

it.each(['heelsCue', 'highLowExample'] as const)('only uses a ready voice for a missing %s recording', async cue => {
  const { audio, get, speaking, error } = setup()
  const { synth, voices, line } = synthesis()
  get.mockRejectedValue(new Error('offline'))
  audio.play('en-IN', cue)
  await flush()
  expect(error).toHaveBeenCalledOnce()
  expect(speaking).toHaveBeenLastCalledWith(false)
  voices.push({ lang: 'en-IN', localService: true })
  synth.dispatchEvent(new Event('voiceschanged'))
  expect(synth.speak).not.toHaveBeenCalled()
  audio.play('en-IN', cue)
  await flush()
  expect(synth.speak).toHaveBeenCalledOnce()
  expect(line().text).toContain(cue === 'heelsCue' ? 'heels' : 'leaf')
  audio.dispose()
})

const intentions = ['water', 'medicine', 'restroom', 'walk'] as const
it.each(['horizontal', 'vertical'] as const)('fetches both directions together for %s but plays only that direction', async cue => {
  const { audio, get, output, sources } = setup()
  const names = ['horizontal', 'vertical']
  for (const locale of ['en-IN', 'ml-IN'] as const) {
    const urls = names.map(name => import.meta.env.BASE_URL + 'audio/' + locale + '/' + name + '.mp3')
    get.mockClear()
    get.mockImplementation(async url => new Response(String(urls.indexOf(url) + 1)))
    output.decodeAudioData.mockImplementation(async data => ({ duration: Number(new TextDecoder().decode(data)) }))
    const count = sources.length
    audio.play(locale, cue)
    await flush()
    expect(get.mock.calls.map(([url]) => url)).toEqual(urls)
    expect(sources.length).toBe(count + 1)
    expect(sources[count].buffer?.duration).toBe(names.indexOf(cue) + 1)
    sources[count].onended?.()
  }
  audio.dispose()
})

const intentionURLs = (locale: string) => intentions.map(name => import.meta.env.BASE_URL + 'audio/' + locale + '/' + name + '.mp3')

it.each(intentions)('requests the same group for %s and plays only the selection', async cue => {
  const { audio, get, output, sources, error } = setup()
  for (const language of ['en-IN', 'ml-IN'] as const) {
    const urls = intentionURLs(language)
    get.mockClear()
    get.mockImplementation(async url => new Response(String(urls.indexOf(url) + 1)))
    output.decodeAudioData.mockImplementation(async bytes => ({ duration: Number(new TextDecoder().decode(bytes)) }))
    const initial = sources.length
    audio.play(language, cue)
    await flush()
    expect(get.mock.calls.map(([url]) => url)).toEqual(urls)
    expect(sources).toHaveLength(initial + 1)
    expect(sources[initial].buffer?.duration).toBe(intentions.indexOf(cue) + 1)
    expect(sources[initial].start).toHaveBeenCalledOnce()
    sources[initial].onended?.()
    const next = (intentions.indexOf(cue) + 1) % intentions.length
    audio.play(language, intentions[next])
    await flush()
    expect(get).toHaveBeenCalledTimes(intentions.length)
    expect(sources).toHaveLength(initial + 2)
    expect(sources[initial + 1].buffer?.duration).toBe(next + 1)
    sources[initial + 1].onended?.()
  }
  expect(error).not.toHaveBeenCalled()
  audio.dispose()
})

it.each(intentions)('plays %s despite a failed sibling, then retries the complete group in order', async cue => {
  const { audio, get, sources, error } = setup()
  const { synth } = synthesis('en-IN')
  const missing = cue === 'water' ? 'walk' : 'water'
  const urls = intentionURLs('en-IN')
  get.mockImplementation(async url => {
    if (url.endsWith('/' + missing + '.mp3')) throw new Error('missing ' + missing)
    return new Response('mp3')
  })
  audio.play('en-IN', cue)
  await flush()
  expect(get.mock.calls.map(([url]) => url)).toEqual(urls)
  expect(sources[0].start).toHaveBeenCalledOnce()
  sources[0].onended?.()
  get.mockImplementation(async () => new Response('mp3'))
  audio.play('en-IN', missing)
  await flush()
  expect(get.mock.calls.map(([url]) => url)).toEqual([...urls, ...urls])
  expect(sources[1].start).toHaveBeenCalledOnce()
  expect(synth.speak).not.toHaveBeenCalled()
  expect(error).not.toHaveBeenCalled()
  audio.dispose()
})

it('does not wait for an unrelated stall and immediately cancels the group on help', async () => {
  const { audio, get, sources, speaking, error } = setup()
  let finish!: (response: Response) => void
  get.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  audio.play('ml-IN', 'walk')
  await flush()
  expect(get.mock.calls.map(([url]) => url)).toEqual(intentionURLs('ml-IN'))
  expect(sources[0].start).toHaveBeenCalledOnce()
  audio.play('ml-IN', 'unwell')
  expect(sources[0].stop).toHaveBeenCalledOnce()
  for (const [, options] of get.mock.calls) expect(options.signal?.aborted).toBe(true)
  await flush()
  expect(get.mock.calls[intentions.length][0]).toMatch(/ml-IN\/unwell\.mp3$/)
  expect(sources[1].start).toHaveBeenCalledOnce()
  finish(new Response('late'))
  await flush()
  expect(sources).toHaveLength(2)
  expect(speaking.mock.calls).toEqual([[true]])
  expect(error).not.toHaveBeenCalled()
  audio.dispose()
})

it.each([
  ['en-IN', 'medicine', 'Stay seated. Take a breath. Hold your support. Next, medicine.'],
  ['en-IN', 'walk', 'Stay seated. Take a breath. Hold your support. Next, a walk.'],
  ['ml-IN', 'walk', 'ഇരിക്കൂ. പതുക്കെ ശ്വാസമെടുക്കൂ. കൈത്താങ്ങിൽ പിടിക്കൂ. അടുത്തത് ചെറിയൊരു നടത്തം.'],
] as const)('uses local %s speech for only the failed %s clip, keeping the mic suspended', async (locale, cue, text) => {
  const { audio, get, sources, speaking, error } = setup()
  const { synth, voices, line } = synthesis('ml-IN', 'en-US', 'en-IN')
  voices.unshift({ lang: locale, localService: false })
  get.mockImplementation(async url => {
    if (url.endsWith('/' + cue + '.mp3')) throw new Error('offline')
    return new Response('mp3')
  })
  audio.play(locale, cue, 'settle')
  await flush()
  expect(get.mock.calls.map(([url]) => url)).toEqual(intentionURLs(locale))
  expect(line().voice).toMatchObject({ lang: locale, localService: true })
  expect(line().text).toBe(text)
  line().onend?.(new Event('end') as SpeechSynthesisEvent)
  await flush()
  expect(synth.speak).toHaveBeenCalledOnce()
  expect(sources[0].start).toHaveBeenCalledOnce()
  expect(speaking.mock.calls).toEqual([[true]])
  sources[0].onended?.()
  expect(speaking.mock.calls).toEqual([[true], [false]])
  expect(error).not.toHaveBeenCalled()
  audio.dispose()
})

it('never uses another language, a remote voice, or an unspecified default', async () => {
  const { audio, get, speaking, error } = setup()
  const { synth, voices } = synthesis('en-IN')
  voices.push({ lang: 'ml-IN', localService: false })
  get.mockRejectedValue(new Error('offline'))
  audio.play('ml-IN', 'choose')
  await flush()
  expect(synth.speak).not.toHaveBeenCalled()
  expect(speaking.mock.calls).toEqual([[true], [false]])
  expect(error).toHaveBeenCalledOnce()
  audio.dispose()
})

it('waits briefly for newly installed voices and times out safely if no voices load', async () => {
  const { audio, output, speaking, error } = setup()
  const { synth, voices, line } = synthesis()
  output.decodeAudioData.mockRejectedValue(new Error('invalid'))
  audio.play('ml-IN', 'restroom')
  await flush()
  voices.push({ lang: 'ml-IN', localService: true })
  synth.dispatchEvent(new Event('voiceschanged'))
  expect(line().text).toContain('അടുത്തത് ശുചിമുറി.')
  expect(line().lang).toBe('ml-IN')
  await vi.advanceTimersByTimeAsync(1000)
  expect(error).not.toHaveBeenCalled()
  audio.stop()
  voices.length = 0
  audio.play('ml-IN', 'choose')
  await vi.advanceTimersByTimeAsync(1000)
  expect(error).toHaveBeenCalledOnce()
  expect(speaking).toHaveBeenLastCalledWith(false)
  voices.push({ lang: 'ml-IN', localService: true })
  synth.dispatchEvent(new Event('voiceschanged'))
  expect(synth.speak).toHaveBeenCalledOnce()
  audio.dispose()
})

it('does not start a late local voice after the user has left the page', async () => {
  const { audio, page, error, speaking } = setup()
  const { synth, voices } = synthesis()
  vi.stubGlobal('AudioContext', undefined)
  audio.unlock()
  await flush()
  audio.play('ml-IN', 'choose')
  await flush()
  expect(synth.getVoices).toHaveBeenCalledOnce()
  page.dispatchEvent(new Event('pagehide'))
  voices.push({ lang: 'ml-IN', localService: true })
  synth.dispatchEvent(new Event('voiceschanged'))
  await vi.runAllTimersAsync()
  expect(synth.speak).not.toHaveBeenCalled()
  expect(error).not.toHaveBeenCalled()
  expect(speaking.mock.calls).toEqual([[true], [false]])
  audio.dispose()
})

it.each(['restricted', 'throw', 'event'])('releases the mic and reports %s speech failure once', async fault => {
  const { audio, get, error, speaking } = setup()
  const { synth, line } = synthesis('en-IN')
  get.mockRejectedValue(new Error('offline'))
  if (fault === 'restricted') synth.getVoices.mockImplementation(() => { throw new Error('unavailable') })
  if (fault === 'throw') synth.speak.mockImplementation(() => { throw new Error('unavailable') })
  audio.play('en-IN', 'focus')
  await flush()
  if (fault === 'event') line().onerror?.(new Event('error') as SpeechSynthesisErrorEvent)
  await vi.runAllTimersAsync()
  expect(speaking.mock.calls).toEqual([[true], [false]])
  expect(error).toHaveBeenCalledOnce()
  audio.dispose()
})

it.each(['stop', 'hidden', 'pagehide', 'dispose', 'superseded'])(
  'cancels local speech on %s and ignores stale speech callbacks', async reason => {
    const { audio, doc, page, get, error, speaking } = setup()
    const { synth, line } = synthesis('en-US', 'ml-IN')
    get.mockRejectedValue(new Error('offline'))
    audio.play('en-IN', 'water')
    await flush()
    expect(line().lang).toBe('en-US')
    const old = line()
    const lateEnd = old.onend
    const lateError = old.onerror
    if (reason === 'stop') audio.stop()
    if (reason === 'hidden') {
      doc.hidden = true
      doc.dispatchEvent(new Event('visibilitychange'))
    }
    if (reason === 'pagehide') page.dispatchEvent(new Event('pagehide'))
    if (reason === 'dispose') audio.dispose()
    if (reason === 'superseded') audio.play('ml-IN', 'urgent')
    lateEnd?.call(old, new Event('end') as SpeechSynthesisEvent)
    lateError?.call(old, new Event('error') as SpeechSynthesisErrorEvent)
    await flush()
    expect(synth.cancel).toHaveBeenCalledOnce()
    if (reason === 'superseded') {
      expect(speaking.mock.calls).toEqual([[true]])
      expect(line(1).text).toContain('ഒന്ന്, ഒന്ന്, രണ്ട്')
      line(1).onend?.(new Event('end') as SpeechSynthesisEvent)
    }
    expect(speaking.mock.calls).toEqual([[true], [false]])
    expect(error).not.toHaveBeenCalled()
    audio.dispose()
    expect(vi.getTimerCount()).toBe(0)
  },
)

it('cancels a stalled recording before speech and fails safely if speech stalls too', async () => {
  const { audio, get, error, speaking, sources } = setup()
  const { synth } = synthesis('en-IN')
  let finish!: (response: Response) => void
  get.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  audio.play('en-IN', 'focus')
  await vi.advanceTimersByTimeAsync(10_000)
  expect(get.mock.calls[0][1].signal?.aborted).toBe(true)
  expect(synth.speak).toHaveBeenCalledOnce()
  finish(new Response('late'))
  await flush()
  expect(sources).toHaveLength(0)
  expect(speaking.mock.calls).toEqual([[true]])
  await vi.advanceTimersByTimeAsync(30_000)
  expect(synth.cancel).toHaveBeenCalledOnce()
  expect(speaking.mock.calls).toEqual([[true], [false]])
  expect(error).toHaveBeenCalledOnce()
  audio.dispose()
})
