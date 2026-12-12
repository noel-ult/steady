import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { loadPreference, remember } from '../family/contact'
import { slowerVisible, type Intent, type Session } from '../session/machine'
import { createAudio, isShiftCue, MAX_SHIFT_DELAY_MS, REPEAT_GUARD_MS, type Cue, type Locale } from './audio'
import { createCommands, supportsLocalVoice, type Command } from './commands'
import type { Phase } from '../types'
import { BLOCK_MS, FOCUS_MS, FOLLOW_UP_PRIVACY_MS, PRACTICE_MS } from '../session/clock'

const cueByPhase: Record<Phase, Cue> = {
  welcome: 'vorIntro', pattern: 'pattern', advice: 'unsure', example: 'watchTurn', target: 'targetCheck', planFirst: 'planFirst',
  home: 'home', prepare: 'guide', focus: 'focus', rest: 'rest', clarity: 'clarity',
  choose: 'standPurpose', seated: 'seated', buffer: 'choose', settle: 'settle', check: 'steady',
  rise: 'rising', afterRise: 'afterRise',
  done: 'complete', unwell: 'unwell',
}

export function cueFor(s: Session): Cue {
  if (slowerVisible(s)) return 'slower'
  if (s.twoTargets && !s.demo) {
    switch (s.phase) {
      case 'welcome': return 'shiftIntro'
      case 'example': return s.lesson === 'watchEnd' ? 'watchEnd' : 'shiftExample'
      case 'target': return 'shiftCheck'
      case 'prepare': return 'shiftGuide'
      case 'focus': return s.paused ? 'restHead' : s.shift?.cue ?? 'restHead'
      case 'clarity': return s.camera && s.elapsedMs < PRACTICE_MS ? 'shiftCameraReview' : 'shiftReview'
      case 'done': return s.last?.outcome === 'stopped' ? 'shiftStop' : 'complete'
    }
  }
  if (s.phase === 'advice' && s.pattern) return s.pattern
  if (s.phase === 'example' && s.lesson) return s.lesson
  if (s.phase === 'buffer' && s.intention) return s.intention
  if (s.phase === 'focus' && !s.demo) {
    if (s.tracking === 'lost' || s.turn?.cue === 'restHead') return 'restHead'
    return s.secondCue ?? s.turn?.cue ?? (s.axis === 'vertical' ? 'coachNod' : 'coachTurn')
  }
  if (s.phase === 'rest' && !s.demo) return 'restHead'
  if (s.phase === 'clarity' && s.camera && s.elapsedMs < PRACTICE_MS) return 'vorCheck'
  if (s.phase === 'done' && !s.demo && s.last?.outcome === 'stopped') return 'vorStop'
  return cueByPhase[s.phase]
}

// A language or sound change can replay a prompt. Let an instruction finish
// naturally, but don't repeat it after its movement or near a rest boundary.
export function canStartCue(s: Session, cue: Cue, now: number) {
  if (s.paused) return false
  if (isShiftCue(cue)) {
    if (s.phase !== 'focus' || !s.twoTargets || s.demo || !s.shift || cueFor(s) !== cue) return false
    if (s.shift.stage === 'moving' || s.shift.stage === 'seen') return false
    const elapsed = Math.max(s.elapsedMs, now - (s.originMs ?? now))
    const age = elapsed - s.shift.since
    return age >= 0 && age <= MAX_SHIFT_DELAY_MS && FOCUS_MS - elapsed % BLOCK_MS >= 3_450
  }
  if (s.phase !== 'focus' || s.demo || cue === 'restHead' || cue === 'slower') return true
  const elapsed = Math.max(s.elapsedMs, now - (s.originMs ?? now))
  const inBlock = elapsed - Math.floor(s.elapsedMs / BLOCK_MS) * BLOCK_MS
  if (s.turn && cue === s.turn.cue) {
    if (s.turn.responded || elapsed - s.turn.since > 1_500) return false
    if (cue === 'returnCentre') return FOCUS_MS - inBlock >= 2_900
    if (cue === 'findCentre') return FOCUS_MS - inBlock >= 3_000
  }
  if (cue === 'coachTurn' || cue === 'coachNod') return inBlock <= 2_500
  return FOCUS_MS - inBlock >= 7_500
}

export function useGuidance(session: Session, send: (intent: Intent) => void, reportOpen = false) {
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
    if (session.phase === 'unwell' || document.hidden || (reportOpen && type !== 'unwell' && type !== 'stop')) return
    const done = type === 'reportedOkay' && (session.phase === 'planFirst' || session.phase === 'advice' || session.phase === 'done')
    if (type === 'unwell' || type === 'stop' || done) stopVoice()
    // A spoken answer or resume cannot restart a released camera.
    if (session.camera && ((type === 'clear' && session.phase === 'clarity') ||
        (type === 'resume' && session.paused))) send({ type: 'cameraOff' })
    send({ type: type === 'stop' || done ? 'home' : type })
  })

  const promptIsCurrent = useEffectEvent((request: Cue) => canStartCue(session, request, performance.now()))
  useLayoutEffect(() => {
    const instance = createAudio(isSpeaking => {
      speaking.current = isSpeaking
      if (isSpeaking) commands.current?.suspend()
      else if (optedIn.current && !document.hidden) commands.current?.start()
    }, () => setAudioFailed(true), promptIsCurrent)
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
  const cue = cueFor(session)
  useEffect(() => {
    if (phase !== 'afterRise') return
    const timer = window.setTimeout(stopVoice, FOLLOW_UP_PRIVACY_MS)
    return () => clearTimeout(timer)
  }, [phase, stopVoice])
  useLayoutEffect(() => {
    if (phase === 'unwell' || phase === 'home') stopVoice()
    setVoiceFailed(false)
  }, [phase, stopVoice])

  // Only a new cue changes the narration. Camera observations update the
  // stage, and a quiet hold can continue across the focus/rest boundary.
  useLayoutEffect(() => {
    if (session.demo || reportOpen || !sound || paused || !active.current || document.hidden || !promptIsCurrent(cue)) audio.current?.stop()
    else if (cue === 'unwell') audio.current?.play(locale, cue, 'urgent')
    else audio.current?.play(locale, cue)
  }, [locale, sound, cue, paused, session.lessonStart, session.demo, reportOpen])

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
    if (phase === 'example') send({ type: 'repeatStep' })
    remember('locale', next)
    setLocale(next)
  }
  function toggleSound() {
    setAudioFailed(false)
    if (!sound) {
      audio.current?.unlock()
      if (phase === 'example') send({ type: 'repeatStep' })
    }
    remember('sound', !sound)
    setSound(!sound)
  }
  function repeat(request: Cue = cue) {
    if (sound && !paused) {
      // Replay the whole current illustration with its voice track even when
      // the next caption was due within a few milliseconds.
      if (phase === 'example' && session.lesson !== 'watchEnd') {
        if (performance.now() - (session.lessonStart ?? 0) >= REPEAT_GUARD_MS) send({ type: 'repeatStep' })
      }
      else if (request === 'quietRest') audio.current?.restAfterWarning(locale)
      else if (canStartCue(session, request, performance.now())) audio.current?.play(locale, request)
    }
  }

  return {
    locale, sound, voiceEnabled, listening, voiceAvailable: supportsLocalVoice(),
    audioFailed, voiceFailed, toggleSound, toggleVoice, stopVoice, changeLocale, unlock, repeat,
    quiet: () => audio.current?.stop(),
  }
}
