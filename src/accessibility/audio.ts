import { speakLocal } from './spokenText'
import { intentions, patterns, type Intention, type Lesson, type Pattern } from '../types'
import type { TurnCue } from '../session/turnGuide'
import type { ShiftCue } from '../session/shiftGuide'

export type Locale = 'en-IN' | 'ml-IN'
export type Cue =
  | 'home' | 'prepare' | 'focus' | 'rest' | 'slower' | 'feet' | 'settle'
  | 'steady' | 'rise' | 'complete' | 'unwell' | 'urgent' | 'send'
  | 'choose' | Intention
  | 'guide' | 'horizontal' | 'vertical' | 'clarity' | 'vorCheck' | 'seated' | 'rising' | 'afterRise'
  | Pattern | Lesson | 'vorIntro' | 'vorStop' | 'standPurpose' | 'pattern' | 'planFirst' | 'targetCheck' | 'quietRest'
  | 'coachTurn' | 'coachNod' | 'otherTurn' | 'otherNod' | TurnCue | 'restHead'
  | 'shiftIntro' | 'shiftExample' | 'shiftCheck' | 'shiftGuide' | ShiftCue | 'sunHigh' | 'leafLow'
  | 'shiftReview' | 'shiftCameraReview' | 'shiftStop'
  | 'activitiesIntro' | 'pickSkills' | 'setReady' | 'highLowExample' | 'newLetter' | 'newPictures'
  | 'seatedIntro' | 'toesCue' | 'heelsCue' | 'handsCue' | 'seatedReview' | 'seatedEnd'

export const REPEAT_GUARD_MS = 1500
export const MAX_TIMED_TURN_DELAY_MS = 2_500
export const MAX_CAMERA_TURN_DELAY_MS = 1_500
// The longest eye cue is 3.44s. The head cue can follow after 4s.
export const MAX_SHIFT_DELAY_MS = 550
const shifts = ['sunEyes', 'sunHead', 'leafEyes', 'leafHead', 'sunHigh', 'leafLow'] as const
export function isShiftCue(cue: Cue): cue is typeof shifts[number] {
  return shifts.some(name => name === cue)
}

const examples = ['watchTurn', 'watchNod', 'shiftExample', 'highLowExample'] as const
const seated = ['toesCue', 'heelsCue', 'handsCue'] as const
const initialTurns = ['coachTurn', 'coachNod'] as const
const oppositeTurns = ['otherTurn', 'otherNod'] as const
const cameraTurns = ['smallTurn', 'smallNod', 'returnCentre', 'otherWay', 'bothWays'] as const

// Exclusive deadlines from the start of the corresponding step. The longest
// seated clip lasts 6.76s of 10s. Allow 11.4s for the high/low preview and
// 10.4s for the other previews inside their 12s illustration.
export function startWindowMs(cue: Cue) {
  if (isShiftCue(cue)) return MAX_SHIFT_DELAY_MS + 1
  if (initialTurns.some(name => name === cue) || oppositeTurns.some(name => name === cue)) return MAX_TIMED_TURN_DELAY_MS + 1
  if (cue === 'findCentre' || cameraTurns.some(name => name === cue)) return MAX_CAMERA_TURN_DELAY_MS + 1
  if (seated.some(name => name === cue)) return 2_500
  if (examples.some(name => name === cue)) return cue === 'highLowExample' ? 600 : 1_600
}

// Make the first request independent of an answer, even before the PWA is
// ready to respond locally. An incomplete group isn't kept between retries.
const groups: readonly (readonly Cue[])[] = [
  intentions, patterns, ['horizontal', 'vertical'], initialTurns,
  ['vorIntro', 'shiftIntro'], examples,
  ['targetCheck', 'shiftCheck', 'newLetter', 'newPictures'], ['guide', 'shiftGuide', 'setReady'],
  ['pickSkills', 'seatedIntro'], seated, ['seatedReview', 'seatedEnd'],
  ['complete', 'vorStop', 'shiftStop'], ['clarity', 'vorCheck', 'shiftReview', 'shiftCameraReview'],
  ['findCentre', ...shifts, ...cameraTurns, 'restHead', ...oppositeTurns, 'comfortablePace'],
]

export function createAudio(
  onSpeaking: (active: boolean) => void,
  onError: () => void,
  canStart: (cue: Cue) => boolean = () => true,
) {
  const decoded = new Map<string, AudioBuffer>()
  let context: AudioContext | undefined
  let active: AbortController | undefined
  let source: AudioBufferSourceNode | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined
  let last: { key: string, at: number, locale: Locale, final: Cue, pending: Cue[] } | undefined
  let disposed = false

  async function ready() {
    if (!context || context.state === 'closed') context = new AudioContext()
    const output = context
    // Call resume inside the original click, before awaiting anything.
    if (output.state !== 'running') await output.resume()
    return output
  }

  function unlock() {
    if (disposed || globalThis.document?.hidden) return
    // A failed unlock can still be recovered by a local voice at playback time.
    void ready().catch(() => {})
  }

  async function decode(output: AudioContext, url: string, signal: AbortSignal) {
    // A full-file GET works with the same response stored by the PWA precache.
    const response = await fetch(url, { mode: 'same-origin', signal })
    if (!response.ok || response.status === 206) throw new Error('Incomplete audio')
    const bytes = await response.arrayBuffer()
    signal.throwIfAborted()
    return output.decodeAudioData(bytes)
  }

  function load(output: AudioContext, locale: Locale, cue: Cue, signal: AbortSignal) {
    const path = (name: Cue) => `${import.meta.env.BASE_URL}audio/${locale}/${name}.mp3`
    const cached = decoded.get(path(cue))
    if (cached) return cached

    // Before the service worker takes control, a single filename could reveal
    // an intention to the host. Request and cache all choices as a unit, even
    // on retries. Playback waits only for the selected recording.
    const group = groups.find(choices => choices.includes(cue)) ?? [cue]
    const clips = group.map(name => decode(output, path(name), signal))
    void Promise.allSettled(clips).then(results => {
      if (!signal.aborted && results.every(result => result.status === 'fulfilled')) {
        results.forEach((result, i) => decoded.set(path(group[i]), result.value))
      }
    })
    return clips[group.indexOf(cue)]
  }

  function cancel() {
    clearTimeout(timeout)
    active?.abort()
    active = undefined
    if (source) {
      source.onended = null
      source.stop()
      source.disconnect()
      source = undefined
    }
  }

  function finish() {
    const speaking = Boolean(active)
    cancel()
    if (speaking) onSpeaking(false)
  }

  function stop() {
    last = undefined
    finish()
  }

  function startStage() {
    const replacing = Boolean(active)
    cancel()
    active = new AbortController()
    // Keep recognition suspended across clips, replacements and speech fallback.
    if (!replacing) onSpeaking(true)
    return active.signal
  }

  function play(locale: Locale, ...cues: Cue[]) {
    if (disposed || globalThis.document?.hidden || !cues.length) return stop()
    // Ignore accidental double taps. A new instruction or language takes effect immediately.
    const key = [locale, ...cues].join('/')
    const at = performance.now()
    if (last?.key === key && at - last.at < REPEAT_GUARD_MS) return
    last = { key, at, locale, final: cues[cues.length - 1], pending: cues }

    function fail(signal: AbortSignal) {
      if (signal.aborted) return
      stop()
      onError()
    }

    function next() {
      if (globalThis.document?.hidden) return stop()
      const cue = cues.shift()
      if (!cue) return finish()
      const signal = startStage()
      const windowMs = startWindowMs(cue)
      // A sound change can request a prompt partway through a step. Check
      // the actual session clock again once the file or local voice is ready.
      const current = () => !globalThis.document?.hidden && (windowMs === undefined || canStart(cue))
      const fallback = () => {
        if (signal.aborted) return
        if (!current()) return stop()
        if (windowMs !== undefined) {
          // Waiting for voiceschanged can outlast the gap before the next
          // instruction. Only use an already available voice for these steps.
          try {
            if (!globalThis.speechSynthesis?.getVoices().length) return fail(signal)
          } catch { return fail(signal) }
        }
        const speech = startStage()
        timeout = setTimeout(() => fail(speech), 30_000)
        speakLocal(locale, cue, speech, next, () => fail(speech))
      }
      // Release the microphone if the clip stalls beyond the usable window.
      timeout = windowMs === undefined ? setTimeout(fallback, 10_000) : setTimeout(stop, windowMs)
      void playFile(cue, signal, current).catch(fallback)
    }

    async function playFile(cue: Cue, signal: AbortSignal, current: () => boolean) {
      const output = await ready()
      if (signal.aborted) return
      const buffer = await load(output, locale, cue, signal)
      if (signal.aborted) return
      if (!current()) return stop()
      const node = output.createBufferSource()
      node.buffer = buffer
      node.connect(output.destination)
      node.onended = () => {
        if (source !== node || signal.aborted) return
        node.disconnect()
        source = undefined
        next()
      }
      try {
        node.start()
      } catch (error) {
        node.disconnect()
        throw error
      }
      source = node
      clearTimeout(timeout)
      timeout = setTimeout(() => fail(signal), buffer.duration * 1000 + 3000)
    }

    next()
  }

  // Opening the rest instructions should neither cut off the warning nor
  // make someone listen to it twice. On a restored page it hasn't played yet.
  function restAfterWarning(locale: Locale) {
    if (last?.locale !== locale || last.final !== 'urgent') return play(locale, 'urgent', 'quietRest')
    if (!active) return play(locale, 'quietRest')
    last.pending.push('quietRest')
    last.final = 'quietRest'
  }

  function onVisibility() {
    if (document.hidden) stop()
  }
  globalThis.document?.addEventListener('visibilitychange', onVisibility)
  globalThis.window?.addEventListener('pagehide', stop)

  function dispose() {
    if (disposed) return
    disposed = true
    globalThis.document?.removeEventListener('visibilitychange', onVisibility)
    globalThis.window?.removeEventListener('pagehide', stop)
    stop()
    decoded.clear()
    if (context && context.state !== 'closed') void context.close().catch(() => {})
    context = undefined
  }

  return { unlock, play, restAfterWarning, stop, dispose }
}
