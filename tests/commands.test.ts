import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Locale } from '../src/accessibility/audio'
import { createCommands, localSpeechAvailable, supportsLocalVoice } from '../src/accessibility/commands'

function setup(locale: Locale = 'en-IN') {
  const started: FakeRecognizer[] = []
  const startCapture = vi.fn()
  class FakeRecognizer {
    static available = vi.fn(async (_options: { langs: string[], processLocally: boolean }) => 'available')
    static install = vi.fn()
    lang = ''
    private local = false
    get processLocally() { return this.local }
    set processLocally(value: boolean) { this.local = value }
    continuous = false
    interimResults = true
    onaudiostart: (() => void) | null = null
    onaudioend: (() => void) | null = null
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    onresult: ((event: ReturnType<typeof speech>) => void) | null = null
    abort = vi.fn()
    start() {
      startCapture()
      started.push(this)
    }
  }
  const doc = Object.assign(new EventTarget(), { hidden: false })
  const page = Object.assign(new EventTarget(), { SpeechRecognition: FakeRecognizer })
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', page)
  const onCommand = vi.fn()
  const unavailable = vi.fn()
  const listening = vi.fn()
  const controls = createCommands(locale, onCommand, unavailable, listening)
  return { controls, onCommand, unavailable, listening, started, startCapture, doc, page, api: FakeRecognizer }
}

function speech(...transcripts: string[]) {
  const results = transcripts.map(transcript => Object.assign([{ transcript }], { isFinal: true }))
  return { results, resultIndex: 0 }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const flush = () => vi.advanceTimersByTimeAsync(0)

it('can render opt-in without probing packs, constructing a recognizer or accessing the microphone', () => {
  const { api, page, started } = setup()
  class ProbeOnly extends api {
    constructor() { super(); throw new Error('unexpected constructor') }
  }
  Object.assign(page, { SpeechRecognition: ProbeOnly })
  expect(supportsLocalVoice()).toBe(true)
  Object.assign(page, { SpeechRecognition: class { static available = api.available } })
  expect(supportsLocalVoice()).toBe(false)
  Object.assign(page, { webkitSpeechRecognition: ProbeOnly })
  expect(supportsLocalVoice()).toBe(true)
  expect(api.available).not.toHaveBeenCalled()
  expect(started).toHaveLength(0)
})

it('checks the pack without capture and starts only once on explicit opt-in', async () => {
  const { controls, started, api } = setup()
  expect(api.available).not.toHaveBeenCalled()
  expect(await localSpeechAvailable('en-IN')).toBe(true)
  expect(api.available).toHaveBeenCalledWith({ langs: ['en-IN'], processLocally: true })
  expect(started).toHaveLength(0)
  controls.start()
  controls.start()
  await flush()
  expect(started).toHaveLength(1)
  expect(started[0]).toMatchObject({
    lang: 'en-IN', processLocally: true, continuous: true, interimResults: false,
  })
  controls.stop()
})

it('shows listening only while capturing and ignores late events across retries and suspension', async () => {
  const { controls, started, listening } = setup()
  controls.start()
  await flush()
  expect(listening).not.toHaveBeenCalled()
  const first = started[0]
  first.onaudiostart?.()
  expect(listening).toHaveBeenLastCalledWith(true)
  first.onaudioend?.()
  expect(listening).toHaveBeenLastCalledWith(false)
  first.onend?.()
  await vi.advanceTimersByTimeAsync(300)
  first.onaudiostart?.()
  expect(listening).toHaveBeenLastCalledWith(false)
  const secondStart = started[1].onaudiostart
  secondStart?.()
  expect(listening).toHaveBeenLastCalledWith(true)
  controls.suspend()
  secondStart?.()
  expect(listening).toHaveBeenLastCalledWith(false)
})

it('allows a local US English pack if Indian English is missing, including on the prefixed API', async () => {
  const { controls, page, api, started } = setup()
  Object.assign(page, { SpeechRecognition: undefined, webkitSpeechRecognition: api })
  api.available.mockResolvedValueOnce('downloadable')
  controls.start()
  await flush()
  expect(api.available.mock.calls).toEqual([
    [{ langs: ['en-IN'], processLocally: true }],
    [{ langs: ['en-US'], processLocally: true }],
  ])
  expect(started[0]).toMatchObject({ lang: 'en-US', processLocally: true })
  expect(api.install).not.toHaveBeenCalled()
  controls.stop()
})

it.each(['downloadable', 'downloading', 'unavailable', 'other'])(
  'never falls back to English, cloud or installation for Malayalam status %s',
  async status => {
    const { controls, api, unavailable, started } = setup('ml-IN')
    api.available.mockResolvedValue(status)
    expect(await localSpeechAvailable('ml-IN')).toBe(false)
    controls.start()
    await flush()
    expect(api.available.mock.calls).toEqual([
      [{ langs: ['ml-IN'], processLocally: true }],
      [{ langs: ['ml-IN'], processLocally: true }],
    ])
    expect(started).toHaveLength(0)
    expect(api.install).not.toHaveBeenCalled()
    expect(unavailable).toHaveBeenCalledOnce()
  },
)

it('rejects partial or blocked browser implementations before starting capture', async () => {
  const { api, page, controls, unavailable, started } = setup()
  api.available.mockRejectedValueOnce(new Error('policy'))
  expect(await localSpeechAvailable('en-IN')).toBe(false)
  Object.assign(page, { SpeechRecognition: class { static available = api.available } })
  expect(await localSpeechAvailable('en-IN')).toBe(false)
  Object.assign(page, { SpeechRecognition: class { processLocally = false } })
  expect(await localSpeechAvailable('en-IN')).toBe(false)
  Object.assign(page, { SpeechRecognition: undefined })
  controls.start()
  await flush()
  expect(started).toHaveLength(0)
  expect(unavailable).toHaveBeenCalledOnce()
})

it.each([
  ['Practice.', 'practice'], ['practise', 'practice'], ['പരിശീലനം', 'practice'], ['എനിക്ക് സുഖമാണ്', 'practice'],
  ['Choose my exercises', 'selectRoutine'], ['Choose exercises', 'selectRoutine'], ['വ്യായാമം തിരഞ്ഞെടുക്കാം', 'selectRoutine'],
  ['After sitting', 'seatedIntro'], ['Feet and hands', 'seatedIntro'], ['കാലും കൈയും', 'seatedIntro'],
  ['കുറേ നേരം ഇരുന്ന ശേഷം', 'seatedIntro'], ['ഇരുന്ന ശേഷം', 'seatedIntro'],
  ['Move my feet and hands', 'seatedIntro'], ['കാലും കൈയും ചലിപ്പിക്കാം', 'seatedIntro'],
  ['Watch all four', 'tour'], ['Watch all 4', 'tour'], ['Watch all', 'tour'], ['നാലും കാണാം', 'tour'],
  ['Repeat one exercise', 'single'], ['One exercise', 'single'], ['ഒരു വ്യായാമം ആവർത്തിക്കാം', 'single'],
  [' Please, stand  up! ', 'standing'], ['എഴുന്നേൽക്കണം', 'standing'], ['എഴുന്നേല്‍ക്കണം', 'standing'],
  ['Water', 'water'], ['Drink water, please.', 'water'], ['വെള്ളം', 'water'], ['വെള്ളം കുടിക്കണം', 'water'],
  ['Medicine', 'medicine'], ['മരുന്ന്', 'medicine'], ['മരുന്ന് കഴിക്കണം', 'medicine'],
  ['Restroom', 'restroom'], ['Rest room', 'restroom'], ['ശുചിമുറി', 'restroom'], ['ടോയ്‌ലറ്റ്', 'restroom'],
  ['Walk around, please.', 'walk'], ['A walk', 'walk'], ['Just walking', 'walk'],
  ['Roaming around', 'walk'], ['Just roaming around', 'walk'],
  ['ഒന്നു നടക്കാൻ', 'walk'], ['ഒന്ന് നടക്കാൻ', 'walk'], ['നടക്കാൻ', 'walk'], ['നടത്തം', 'walk'],
  ['I feel dizzy', 'unwell'], ['I’m dizzy', 'unwell'], ['തല ചുറ്റുന്നു', 'unwell'], ['തലകറക്കം', 'unwell'], ['വയ്യ', 'unwell'],
  ['STOP', 'stop'], ['നിർത്തൂ', 'stop'], ['നിര്‍ത്തൂ', 'stop'],
  ['Start', 'start'], ['തുടങ്ങൂ', 'start'], ['Pause', 'pause'], ['പോസ്', 'pause'], ['കാത്തിരിക്കൂ', 'pause'],
  ['Side to side', 'horizontal'], ['ഇരുവശത്തേക്കും', 'horizontal'],
  ['Up and down', 'vertical'], ['മുകളിലേക്കും താഴേക്കും', 'vertical'],
  ['Clear and comfortable', 'clear'], ['വ്യക്തമായി കണ്ടു, സുഖമാണ്', 'clear'],
  ['X is blurry', 'blur'], ['അക്ഷരം മങ്ങി', 'blur'],
  ['Picture is blurry', 'blur'], ['The pictures are blurry', 'blur'], ['ചിത്രം മങ്ങി', 'blur'], ['ചിത്രങ്ങൾ മങ്ങി', 'blur'],
  ['Stop and rest', 'blur'], ['നിർത്തി വിശ്രമിക്കാം', 'blur'],
  ['Dizziness advice', 'supported'], ['തലകറക്കത്തെക്കുറിച്ച്', 'supported'],
  ['Show me the exercise', 'watch'], ['വ്യായാമം കാണിക്കൂ', 'watch'],
  ['I feel faint', 'unwell'], ['I feel unsteady', 'unwell'], ['സഹായിക്കൂ', 'unwell'],
  ['Done', 'reportedOkay'], ['കഴിഞ്ഞു', 'reportedOkay'],
  ['I’m seated and well', 'supported'], ['ഞാൻ ഇരിക്കുന്നു, സുഖമാണ്', 'supported'],
  ['After getting up', 'gettingUp'], ['എഴുന്നേൽക്കുമ്പോൾ', 'gettingUp'],
  ['Turning in bed', 'rolling'], ['കിടക്കയിൽ തിരിയുമ്പോൾ', 'rolling'],
  ['Other or unsure', 'unsure'], ['മറ്റു സമയത്ത് / അറിയില്ല', 'unsure'],
  ['Watch a 3D example', 'watch'], ['മാതൃക കാണൂ', 'watch'],
  ['One target', 'oneTarget'], ['1 target', 'oneTarget'], ['ഒരു ചിത്രം', 'oneTarget'], ['ഒരു ലക്ഷ്യം', 'oneTarget'],
  ['Two targets, please', 'twoTargets'], ['2 targets', 'twoTargets'], ['Two pictures', 'twoTargets'],
  ['രണ്ടു ചിത്രങ്ങൾ', 'twoTargets'], ['രണ്ട് ചിത്രങ്ങൾ', 'twoTargets'], ['രണ്ട് ലക്ഷ്യങ്ങൾ', 'twoTargets'],
  ['Pause example', 'pause'], ['Resume example', 'resume'],
  ['Watch again', 'rewatch'], ['വീണ്ടും കാണൂ', 'rewatch'],
  ['Finish here', 'finishLesson'], ['ഇവിടെ നിർത്താം', 'finishLesson'],
  ['Resume', 'resume'], ['തുടരൂ', 'resume'],
])('matches the complete phrase %s', async (text, command) => {
  const { controls, started, onCommand } = setup(/[ഀ-ൿ]/u.test(text) ? 'ml-IN' : 'en-IN')
  controls.start()
  await flush()
  started[0].onresult?.(speech(text))
  expect(onCommand.mock.calls).toEqual([[command]])
  expect(started[0].abort).toHaveBeenCalledTimes(command === 'stop' || command === 'unwell' ? 1 : 0)
  controls.stop()
})

it('ignores prior, interim, negated, ambiguous and non-navigation speech', async () => {
  const { controls, started, onCommand } = setup()
  controls.start()
  await flush()
  const interim = speech('stop', 'stand up')
  started[0].onresult?.(speech('My therapist taught me this', 'തെറാപ്പിസ്റ്റ് എന്നെ പഠിപ്പിച്ചു'))
  interim.resultIndex = 1
  interim.results[1].isFinal = false
  started[0].onresult?.(interim)
  for (const phrase of [
    "don't stand up", 'please do not start', 'start or stop', 'steady', 'yes', 'I feel steady',
    'no water', 'water or medicine', 'take more medicine', 'വെള്ളം വേണ്ട', 'എനിക്ക് ബാലൻസ് ഉണ്ട്',
    "don't walk around", 'a walk or water', 'നടക്കാൻ വേണ്ട', 'നടത്തം വേണ്ട', 'I feel steady enough to walk',
    'send', 'call 112', 'വിളിക്കൂ', 'അയയ്ക്കൂ', 'എഴുന്നേൽക്കരുത്',
    'one target or two targets', 'not two targets', 'two targets and start', 'രണ്ട് ചിത്രങ്ങൾ വേണ്ട',
    "don't watch all four", 'choose exercises and start', 'one exercise or feet and hands', 'കാലും കൈയും വേണ്ട',
    'turn your head', 'sun', 'leaf', 'look at the sun', 'ഞാൻ പഠിച്ചിട്ടുണ്ട്',
  ]) started[0].onresult?.(speech(phrase))
  expect(onCommand).not.toHaveBeenCalled()
  started[0].onresult?.(speech('stand up', 'I feel dizzy'))
  expect(onCommand.mock.calls).toEqual([['unwell']])
  expect(started[0].abort).toHaveBeenCalledOnce()
})

it.each([
  ['en-IN', ['water', 'stop', 'restroom'], 'stop'],
  ['en-IN', ['walk around', 'I feel dizzy'], 'unwell'],
  ['en-IN', ['two targets', 'stop'], 'stop'],
  ['en-IN', ['watch all four', 'stop'], 'stop'],
  ['ml-IN', ['കാലും കൈയും', 'തല ചുറ്റുന്നു'], 'unwell'],
  ['ml-IN', ['രണ്ട് ചിത്രങ്ങൾ', 'തല ചുറ്റുന്നു'], 'unwell'],
  ['ml-IN', ['നടക്കാൻ', 'നിർത്തൂ'], 'stop'],
  ['ml-IN', ['മരുന്ന്', 'നിർത്തൂ', 'തല ചുറ്റുന്നു'], 'unwell'],
] as const)('prioritizes a safety exit over a spoken intention in one %s result', async (locale, words, exit) => {
  const { controls, started, onCommand } = setup(locale)
  controls.start()
  await flush()
  const receive = started[0].onresult
  receive?.(speech(...words))
  receive?.(speech(words[0]))
  expect(onCommand.mock.calls).toEqual([[exit]])
  expect(started[0].abort).toHaveBeenCalledOnce()
})

it('suspends during prompts and discards pending checks, stale speech and restarts', async () => {
  const { controls, started, api, onCommand, unavailable } = setup()
  let finish!: (status: string) => void
  api.available.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  controls.start()
  controls.suspend()
  controls.start()
  finish('unavailable')
  await flush()
  expect(api.available).toHaveBeenCalledTimes(2)
  expect(started).toHaveLength(1)
  const previous = started[0]
  const oldResult = previous.onresult
  const oldEnd = previous.onend
  controls.suspend()
  expect(previous.abort).toHaveBeenCalledOnce()
  controls.start()
  await flush()
  oldResult?.(speech('stop'))
  oldEnd?.()
  await vi.advanceTimersByTimeAsync(1000)
  expect(started).toHaveLength(2)
  expect(onCommand).not.toHaveBeenCalled()
  started[1].onend?.()
  controls.stop()
  await vi.advanceTimersByTimeAsync(1000)
  expect(started).toHaveLength(2)
  expect(unavailable).not.toHaveBeenCalled()
})

it('rechecks on a normal end and never loops on an error or denied start', async () => {
  const { controls, started, api, unavailable, startCapture } = setup()
  controls.start()
  await flush()
  started[0].onend?.()
  await vi.advanceTimersByTimeAsync(1000)
  expect(api.available).toHaveBeenCalledTimes(2)
  expect(started).toHaveLength(2)
  const end = started[1].onend
  started[1].onerror?.()
  end?.()
  await vi.advanceTimersByTimeAsync(5000)
  expect(unavailable).toHaveBeenCalledOnce()
  expect(started).toHaveLength(2)
  startCapture.mockImplementationOnce(() => { throw new Error('denied') })
  controls.start()
  await vi.advanceTimersByTimeAsync(5000)
  expect(unavailable).toHaveBeenCalledTimes(2)
  expect(startCapture).toHaveBeenCalledTimes(3)
})

it('stops on page hide and never starts in the background or automatically on return', async () => {
  const { controls, started, doc, page } = setup()
  controls.start()
  await flush()
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  expect(started[0].abort).toHaveBeenCalledOnce()
  controls.start()
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(1000)
  expect(started).toHaveLength(1)
  controls.start()
  await flush()
  page.dispatchEvent(new Event('pagehide'))
  expect(started[1].abort).toHaveBeenCalledOnce()
})

it('backs off entirely when a recognizer repeatedly ends immediately without an error', async () => {
  const { controls, started, unavailable } = setup()
  controls.start()
  await flush()
  for (let i = 0; i < 3; i++) {
    started[i].onend?.()
    await vi.advanceTimersByTimeAsync(300)
  }
  await vi.advanceTimersByTimeAsync(5_000)
  expect(started).toHaveLength(3)
  expect(unavailable).toHaveBeenCalledOnce()
})
