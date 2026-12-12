import type { Locale } from './audio'
import type { Intention, Pattern } from '../types'

export type Command = Intention | 'practice' | 'standing' | 'unwell' | 'stop' | 'start' | 'pause' | 'resume'
  | 'single' | 'selectRoutine' | 'seatedIntro' | 'tour'
  | 'horizontal' | 'vertical' | 'clear' | 'blur' | 'reportedOkay'
  | Pattern | 'supported' | 'watch' | 'rewatch' | 'finishLesson' | 'oneTarget' | 'twoTargets'

// Only whole utterances can navigate. In particular, "don't stand up" is not a command.
const phrases: Record<Command, string[]> = {
  selectRoutine: ['choose my exercises', 'choose exercises', 'വ്യായാമം തിരഞ്ഞെടുക്കാം'],
  seatedIntro: ['after sitting', 'feet and hands', 'move my feet and hands', 'കാലും കൈയും', 'ഇരുന്ന ശേഷം', 'കുറേ നേരം ഇരുന്ന ശേഷം', 'കാലും കൈയും ചലിപ്പിക്കാം'],
  tour: ['watch all four', 'watch all 4', 'watch all', 'നാലും കാണാം'],
  single: ['repeat one exercise', 'one exercise', 'ഒരു വ്യായാമം ആവർത്തിക്കാം'],
  supported: ['dizziness advice', 'advice and examples', 'തലകറക്കത്തെക്കുറിച്ച്', 'im seated and well', 'i am seated and well', 'seated and well', 'ഞാൻ ഇരിക്കുന്നു സുഖമാണ്'],
  gettingUp: ['when i get up', 'after getting up', 'on standing', 'എഴുന്നേൽക്കുമ്പോൾ'],
  rolling: ['turning in bed', 'when i turn in bed', 'കിടക്കയിൽ തിരിയുമ്പോൾ'],
  unsure: ['another time', 'another time or unsure', 'other or unsure', 'മറ്റൊരു സമയത്ത്', 'മറ്റു സമയത്ത്', 'മറ്റു സമയത്ത് അറിയില്ല'],
  watch: ['show me', 'watch', 'show me the exercise', 'കാണിക്കൂ', 'വ്യായാമം കാണിക്കൂ', 'show the example', 'show me the example', 'watch a 3d example',
    'watch a three d example', 'watch a 3 d example', 'മാതൃക കാണിക്കൂ', 'മാതൃക കാണൂ'],
  rewatch: ['show again', 'watch again', 'വീണ്ടും കാണിക്കൂ', 'വീണ്ടും കാണൂ'],
  finishLesson: ['finish here', 'ഇവിടെ നിർത്താം'],
  oneTarget: ['one target', '1 target', 'one picture', 'ഒരു ചിത്രം', 'ഒരു ലക്ഷ്യം'],
  twoTargets: ['two targets', '2 targets', 'two pictures', 'രണ്ടു ചിത്രങ്ങൾ', 'രണ്ട് ചിത്രങ്ങൾ', 'രണ്ടു ലക്ഷ്യങ്ങൾ', 'രണ്ട് ലക്ഷ്യങ്ങൾ'],
  horizontal: ['side to side', 'horizontal', 'ഇരുവശത്തേക്കും', 'വശങ്ങളിലേക്ക്'],
  vertical: ['up and down', 'vertical', 'മുകളിലേക്കും താഴേക്കും'],
  blur: ['x is blurry', 'the x is blurry', 'blurry', 'the letter is blurry', 'it is blurry', 'stop and rest',
    'picture is blurry', 'the picture is blurry', 'pictures are blurry', 'the pictures are blurry',
    'അക്ഷരം മങ്ങി', 'ചിത്രം മങ്ങി', 'ചിത്രങ്ങൾ മങ്ങി', 'മങ്ങി', 'നിർത്തി വിശ്രമിക്കാം'],
  clear: ['clear and comfortable', 'വ്യക്തമായി കണ്ടു സുഖമാണ്'],
  reportedOkay: ['done', 'finished', 'കഴിഞ്ഞു'],
  water: ['water', 'drink water', 'വെള്ളം', 'വെള്ളം കുടിക്കണം'],
  medicine: ['medicine', 'medication', 'മരുന്ന്', 'മരുന്ന് കഴിക്കണം'],
  restroom: ['restroom', 'rest room', 'bathroom', 'toilet', 'ശുചിമുറി', 'ടോയ്ലറ്റ്', 'ടോയ്‌ലറ്റ്'],
  walk: [
    'walk', 'a walk', 'walk around', 'go for a walk', 'just a walk', 'just walking',
    'i want to walk', 'i want to walk around', 'roam around', 'roaming around', 'just roaming around',
    'നടത്തം', 'നടക്കാൻ', 'ഒന്നു നടക്കാൻ', 'ഒന്ന് നടക്കാൻ', 'നടക്കണം', 'ഒന്ന് നടക്കണം', 'ഒന്നു നടക്കണം',
  ],
  practice: [
    'practice', 'practise', 'start practice', 'exercise', 'im feeling okay', 'i am feeling okay',
    'പരിശീലനം', 'പരിശീലിക്കാം', 'പ്രാക്ടീസ്', 'എനിക്ക് സുഖമാണ്',
  ],
  standing: [
    'stand', 'stand up', 'get up', 'help me stand', 'help me stand up', 'i want to stand up',
    'i need to stand up', 'im about to stand up', 'i am about to stand up',
    'എഴുന്നേൽക്കണം', 'എനിക്ക് എഴുന്നേൽക്കണം', 'എഴുന്നേൽക്കാം', 'എഴുന്നേൽക്കുക', 'എഴുന്നേൽക്കാൻ പോകുന്നു',
  ],
  unwell: [
    'help', 'help me', 'i need help', 'i feel faint', 'i feel unsteady', 'im unsteady',
    'i feel lightheaded', 'i feel light headed', 'im not sure', 'im not steady', 'im not okay',
    'സഹായിക്കൂ', 'സഹായം വേണം', 'ബാലൻസ് തെറ്റുന്നു', 'ബോധം പോകുന്നു',
    'dizzy', 'i feel dizzy', 'im dizzy', 'i am dizzy', 'feeling dizzy', 'i feel unwell',
    'unwell', 'i feel dizzy or unwell', 'i feel sick', 'i dont feel well', 'വയ്യ', 'എനിക്ക് വയ്യ',
    'തല ചുറ്റുന്നു', 'തലചുറ്റുന്നു', 'തലചുറ്റൽ',
    'തല കറങ്ങുന്നു', 'തലകറങ്ങുന്നു', 'തലകറക്കം', 'എനിക്ക് തല ചുറ്റുന്നു', 'എനിക്ക് തലചുറ്റുന്നു',
    'എനിക്ക് തല കറങ്ങുന്നു', 'എനിക്ക് തലകറങ്ങുന്നു', 'സുഖമില്ല', 'എനിക്ക് സുഖമില്ല',
  ],
  stop: ['stop', 'stop now', 'stop practice', 'cancel', 'നിർത്തൂ', 'നിർത്തു', 'നിർത്തുക', 'മതി', 'സ്റ്റോപ്പ്'],
  start: ['start', 'begin', 'തുടങ്ങൂ', 'തുടങ്ങാം', 'തുടങ്ങുക', 'ആരംഭിക്കുക', 'സ്റ്റാർട്ട്'],
  pause: ['pause', 'pause practice', 'pause example', 'take a break', 'wait', 'പോസ്', 'ഇടവേള', 'കാത്തിരിക്കൂ', 'വിശ്രമിക്കാം'],
  resume: ['resume', 'continue', 'resume practice', 'resume example', 'തുടരൂ', 'തുടരുക', 'തുടരാം', 'വീണ്ടും തുടങ്ങൂ'],
}

function match(transcript: string) {
  const text = transcript.normalize().toLowerCase()
    // Convert old chillu spellings without splitting consonant clusters
    // such as the double ല in അറിയില്ല.
    .replace(/ല്(?:\u200d|(?=$|[\s\p{P}]))/gu, 'ൽ')
    .replace(/ര്(?:\u200d|(?=$|[\s\p{P}]))/gu, 'ർ')
    .replace(/['’]/gu, '')
    .replace(/[\s\p{P}]+/gu, ' ')
    .trim()
    .replace(/^(please|ദയവായി) | (please|ദയവായി)$/gu, '')
  return (Object.keys(phrases) as Command[]).find(command => phrases[command].includes(text))
}

// The DOM library has the result types but lacks the experimental recognizer.
interface Recognizer {
  processLocally: boolean
  lang: string
  continuous: boolean
  interimResults: boolean
  onaudiostart: (() => void) | null
  onaudioend: (() => void) | null
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start(): void
  abort(): void
}

interface RecognitionAPI {
  new(): Recognizer
  prototype: Recognizer
  available(options: { langs: string[], processLocally: true }): Promise<string>
}

function recognitionAPI() {
  const browser = (globalThis.window ?? globalThis) as {
    SpeechRecognition?: RecognitionAPI
    webkitSpeechRecognition?: RecognitionAPI
  }
  return [browser.SpeechRecognition, browser.webkitSpeechRecognition].find(api =>
    typeof api === 'function' && typeof api.available === 'function' &&
    api.prototype && 'processLocally' in api.prototype,
  )
}

// Safe for rendering the opt-in control. Do not probe installed languages before opt-in.
export function supportsLocalVoice(): boolean {
  return Boolean(recognitionAPI())
}

async function localRecognizer(locale: Locale, signal?: AbortSignal): Promise<Recognizer | undefined> {
  try {
    const Recognition = recognitionAPI()
    if (!Recognition) return
    const recognizer = new Recognition()
    recognizer.processLocally = true
    if (recognizer.processLocally !== true) return
    const languages = locale === 'en-IN' ? ['en-IN', 'en-US'] : [locale]
    for (const lang of languages) {
      const status = await Recognition.available({ langs: [lang], processLocally: true })
      if (signal?.aborted) return
      if (status === 'available') {
        recognizer.lang = lang
        recognizer.continuous = true
        recognizer.interimResults = false
        return recognizer
      }
    }
  } catch {
    // Policy restrictions or missing local support leave touch controls available.
  }
  return undefined
}

export async function localSpeechAvailable(locale: Locale): Promise<boolean> {
  return Boolean(await localRecognizer(locale))
}

export function createCommands(
  locale: Locale,
  onCommand: (command: Command) => void,
  onUnavailable: () => void,
  onListening: (listening: boolean) => void,
) {
  let session: AbortController | undefined
  let active: Recognizer | undefined
  let retry: ReturnType<typeof setTimeout> | undefined

  function stop() {
    session?.abort()
    session = undefined
    clearTimeout(retry)
    const previous = active
    active = undefined
    if (previous) {
      previous.onaudiostart = previous.onaudioend = null
      previous.onresult = previous.onerror = previous.onend = null
      onListening(false)
      // abort() discards pending speech, whereas stop() can still deliver it.
      previous.abort()
    }
  }

  function start() {
    if (session || globalThis.document?.hidden) return
    session = new AbortController()
    const { signal } = session
    let rapidEnds = 0
    globalThis.window?.addEventListener('pagehide', stop, { signal })
    globalThis.document?.addEventListener('visibilitychange', () => {
      if (document.hidden) stop()
    }, { signal })

    function fail() {
      if (signal.aborted) return
      stop()
      onUnavailable()
    }

    async function listen() {
      const recognizer = await localRecognizer(locale, signal)
      if (signal.aborted) return
      if (globalThis.document?.hidden) return stop()
      if (!recognizer?.processLocally) return fail()
      active = recognizer
      const startedAt = performance.now()
      // start() can return while the browser is still asking for permission.
      recognizer.onaudiostart = () => {
        if (active === recognizer && !globalThis.document?.hidden) onListening(true)
      }
      recognizer.onaudioend = () => {
        if (active === recognizer) onListening(false)
      }
      recognizer.onresult = event => {
        if (active !== recognizer || globalThis.document?.hidden) return
        rapidEnds = 0
        let command: Command | undefined
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (!result?.isFinal || !result[0]) continue
          const next = match(result[0].transcript)
          if (!command || next === 'stop' || next === 'unwell' || (next === 'blur' && command !== 'stop')) command = next
          if (command === 'unwell') break
        }
        if (!command) return
        if (command === 'stop' || command === 'unwell') stop()
        onCommand(command)
      }
      recognizer.onerror = () => {
        if (active === recognizer) fail()
      }
      recognizer.onend = () => {
        if (active !== recognizer) return
        active = undefined
        onListening(false)
        // Some implementations terminate immediately without raising an error.
        rapidEnds = performance.now() - startedAt < 1000 ? rapidEnds + 1 : 0
        if (rapidEnds >= 3) return fail()
        retry = setTimeout(() => void listen().catch(fail), 300)
      }
      recognizer.start()
    }

    void listen().catch(fail)
  }

  // The caller owns opt-in and may resume after a spoken cue with start().
  return { start, suspend: stop, stop }
}
