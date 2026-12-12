import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { loadPreference, remember } from '../family/contact'
import { slowerVisible, type Intent, type Session } from '../session/machine'
import { createAudio, type Cue, type Locale } from './audio'
import { createCommands, supportsLocalVoice, type Command } from './commands'
import type { Phase } from '../types'
import { FOLLOW_UP_PRIVACY_MS } from '../session/clock'

const cueByPhase: Record<Phase, Cue> = {
  home: 'home', prepare: 'guide', focus: 'focus', rest: 'rest', clarity: 'clarity',
  choose: 'choose', seated: 'seated', buffer: 'choose', settle: 'settle', check: 'steady',
  rise: 'rising', afterRise: 'afterRise',
  done: 'complete', unwell: 'unwell',
}

export function useGuidance(session: Session, send: (intent: Intent) => void) {
  const [locale, setLocale] = useState(() => loadPreference('locale'))
  const [sound, setSound] = useState(() => loadPreference('sound'))
  const [audioFailed, setAudioFailed] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceFailed, setVoiceFailed] = useState(false)
  const audio = useRef<ReturnType<typeof createAudio> | null>(null)
  const commands = useRef<ReturnType<typeof createCommands> | null>(null)
  const optedIn = useRef(false)
  const speaking = useRef(false)
  const active = useRef(false)

  const stopVoice = useCallback(() => {
    optedIn.current = false
    commands.current?.stop()
    setVoiceEnabled(false)
  }, [])

  const fromVoice = useEffectEvent((type: Command) => {
    if (session.phase === 'unwell' || document.hidden) return
    if (type === 'unwell' || type === 'stop') stopVoice()
    send({ type: type === 'stop' ? 'home' : type })
  })

  useLayoutEffect(() => {
    const instance = createAudio(isSpeaking => {
      speaking.current = isSpeaking
      if (isSpeaking) commands.current?.suspend()
      else if (optedIn.current && !document.hidden) commands.current?.start()
    }, () => setAudioFailed(true))
    audio.current = instance
    return () => { audio.current = null; instance.dispose() }
  }, [])

  useLayoutEffect(() => {
    const instance = createCommands(locale, fromVoice, () => {
      stopVoice()
      setVoiceFailed(true)
    }, setListening)
    commands.current = instance
    return () => {
      optedIn.current = false
      commands.current = null
      instance.stop()
    }
  }, [locale, stopVoice])

  // Once a rise cue was shown, returning to the app can only replay the
  // conditional follow-up. Do not turn the microphone back on.
  const missedCheckIn = useRef(false)
  const restoreFollowUp = useEffectEvent(() => {
    if (document.hidden || !missedCheckIn.current) return
    missedCheckIn.current = false
    if (sound && active.current && session.phase === 'afterRise') audio.current?.play(locale, 'afterRise')
  })
  const leaving = useEffectEvent(() => {
    missedCheckIn.current = session.phase === 'rise' || session.phase === 'afterRise'
    stopVoice()
  })
  useEffect(() => {
    const visibility = () => { if (document.hidden) leaving(); else restoreFollowUp() }
    const hide = () => leaving()
    const show = () => restoreFollowUp()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
    }
  }, [])

  useLayoutEffect(() => { document.documentElement.lang = locale }, [locale])
  const { phase, paused } = session
  const cue = phase === 'buffer' && session.intention ? session.intention
    : phase === 'focus' && !session.demo && session.axis ? session.axis
    : phase === 'done' && !session.demo && session.last?.outcome === 'stopped' ? 'rest' : cueByPhase[phase]
  const slower = slowerVisible(session)
  useEffect(() => {
    if (phase !== 'afterRise') return
    const timer = window.setTimeout(stopVoice, FOLLOW_UP_PRIVACY_MS)
    return () => clearTimeout(timer)
  }, [phase, stopVoice])
  useLayoutEffect(() => {
    if (phase === 'unwell' || phase === 'home') stopVoice()
    setVoiceFailed(false)
  }, [phase, stopVoice])

  useLayoutEffect(() => {
    if (!sound || paused || !active.current || document.hidden) audio.current?.stop()
    else audio.current?.play(locale, cue)
  }, [locale, sound, cue, paused])

  useLayoutEffect(() => {
    if (sound && slower) {
      audio.current?.play(locale, 'slower')
      return () => audio.current?.stop()
    }
  }, [slower, sound, locale])

  function toggleVoice() {
    if (optedIn.current) return stopVoice()
    setVoiceFailed(false)
    optedIn.current = true
    setVoiceEnabled(true)
    if (!speaking.current) commands.current?.start()
  }

  function unlock() {
    if (sound && (!active.current || audioFailed)) {
      setAudioFailed(false)
      audio.current?.unlock()
    }
    active.current = true
  }
  function changeLocale(next: Locale) {
    stopVoice()
    setVoiceFailed(false)
    remember('locale', next)
    setLocale(next)
  }
  function toggleSound() {
    setAudioFailed(false)
    if (!sound) audio.current?.unlock()
    remember('sound', !sound)
    setSound(!sound)
  }
  function repeat(request: Cue = cue) {
    if (sound && !paused) audio.current?.play(locale, request)
  }

  return {
    locale, sound, voiceEnabled, listening, voiceAvailable: supportsLocalVoice(),
    audioFailed, voiceFailed, toggleSound, toggleVoice, changeLocale, unlock, repeat,
    quiet: () => audio.current?.stop(),
  }
}
