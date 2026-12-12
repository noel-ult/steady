import type { Cue, Locale } from './audio'
import { strings } from './translations'

// Only bundled scripts go to speech. Never interpolate contacts or session data.
function prompt(locale: Locale, cue: Cue): string {
  const t = strings[locale]
  const ml = locale === 'ml-IN'
  switch (cue) {
    case 'home': return t.title
    case 'feet': return ml ? t.feet : `${t.stay}. ${t.feet}`
    case 'rise': return `${t.rise} ${t.wait}`
    case 'complete': return `${t.complete}. ${t.takeTime}`
    case 'unwell': return `${t.safe} ${t.dizzy}`
    case 'urgent': return t.urgent.replace('112', ml ? 'ഒന്ന്, ഒന്ന്, രണ്ട്' : 'one, one, two')
    case 'choose': return ml ? 'എന്തിനാണ് എഴുന്നേൽക്കുന്നത്?' : 'What are you getting up for?'
    case 'water': case 'medicine': case 'restroom': case 'walk': {
      const next = {
        water: ml ? 'വെള്ളം' : 'water',
        medicine: ml ? 'മരുന്ന്' : 'medicine',
        restroom: ml ? 'ശുചിമുറി' : 'the restroom',
        walk: ml ? 'ചെറിയൊരു നടത്തം' : 'a walk',
      }[cue]
      return ml
        ? `ഇരിക്കൂ. പതുക്കെ ശ്വാസമെടുക്കൂ. കൈത്താങ്ങിൽ പിടിക്കൂ. അടുത്തത് ${next}.`
        : `Stay seated. Take a breath. Hold your support. Next, ${next}.`
    }
    default: return t[cue]
  }
}

export function speakLocal(
  locale: Locale,
  cue: Cue,
  signal: AbortSignal,
  ended: () => void,
  failed: () => void,
) {
  let waiting = false
  function start() {
    if (signal.aborted) return
    try {
      const synthesis = globalThis.speechSynthesis
      if (!synthesis || typeof SpeechSynthesisUtterance === 'undefined') return failed()
      const voices = synthesis.getVoices()
      // Some browsers populate the list asynchronously on first use.
      if (!voices.length && !waiting && typeof synthesis.addEventListener === 'function') {
        waiting = true
        const timer = setTimeout(failed, 800)
        const ready = () => {
          clearTimeout(timer)
          start()
        }
        synthesis.addEventListener('voiceschanged', ready, { once: true })
        signal.addEventListener('abort', () => {
          clearTimeout(timer)
          synthesis.removeEventListener('voiceschanged', ready)
        }, { once: true })
        return
      }

      const language = locale.split('-')[0]
      const local = voices.filter(v => v.localService === true && v.lang.toLowerCase().split(/[-_]/)[0] === language)
      const voice = local.find(v => v.lang.toLowerCase() === locale.toLowerCase()) ?? local[0]
      if (!voice) return failed()
      const utterance = new SpeechSynthesisUtterance(prompt(locale, cue))
      utterance.voice = voice
      if (utterance.voice?.localService !== true) return failed()
      utterance.lang = voice.lang
      utterance.rate = 0.9
      const complete = (callback: () => void) => {
        if (signal.aborted) return
        signal.removeEventListener('abort', cancel)
        callback()
      }
      utterance.onend = () => complete(ended)
      utterance.onerror = () => complete(failed)
      function cancel() {
        utterance.onend = utterance.onerror = null
        synthesis.cancel()
      }
      signal.addEventListener('abort', cancel, { once: true })
      synthesis.speak(utterance)
    } catch {
      failed()
    }
  }

  start()
}
