import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { loadPreference, remember } from '../family/contact'
import { slowerVisible, type Intent, type Session } from '../session/machine'
import { createAudio, type Cue, type Locale } from './audio'
import { createCommands, supportsLocalVoice, type Command } from './commands'
import type { Phase } from '../types'

const cueByPhase: Record<Phase, Cue> = {
  home: 'home', prepare: 'prepare', focus: 'focus', rest: 'rest',
  choose: 'choose', buffer: 'choose', settle: 'settle', check: 'steady', rise: 'rise',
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

  useEffect(() => {
    const visibility = () => { if (document.hidden) stopVoice() }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', stopVoice)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', stopVoice)
    }
  }, [stopVoice])

  useLayoutEffect(() => { document.documentElement.lang = locale }, [locale])
  const { phase, paused } = session
  const cue = phase === 'buffer' && session.intention ? session.intention : cueByPhase[phase]
  const slower = slowerVisible(session)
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
