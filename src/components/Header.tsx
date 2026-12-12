import { ChartNoAxesColumn, Globe, Mic, MicOff, Volume2, VolumeX } from 'lucide-react'
import type { Locale } from '../accessibility/audio'
import { strings } from '../accessibility/translations'

interface HeaderProps {
  audioFailed: boolean
  voiceFailed: boolean
  locale: Locale
  changeLocale: (value: Locale) => void
  sound: boolean
  toggleSound: () => void
  familyOpen: boolean
  toggleFamily?: () => void
  listening: boolean
  toggleVoice?: () => void
}

export function Header({ locale, changeLocale, sound, toggleSound, toggleFamily, familyOpen, listening, toggleVoice, audioFailed, voiceFailed }: HeaderProps) {
  const t = strings[locale]
  const nextLocale = locale === 'en-IN' ? 'ml-IN' : 'en-IN'
  const SoundIcon = sound && !audioFailed ? Volume2 : VolumeX
  const soundLabel = audioFailed ? t.noSound : sound ? t.soundOn : t.soundOff
  const alert = audioFailed ? t.audioUnavailable : voiceFailed ? t.voiceError : undefined
  const VoiceIcon = listening ? Mic : MicOff
  const voiceLabel = (listening ? t.listening : t.voiceWaiting) + ' ' + t.voice
  return (
    <header className="site-header">
      <div className="header-wrap flex items-center justify-between">
        <div className="header-status">
          <div className={'brand flex items-center' + (alert ? ' invisible' : '')} lang="en">
            <img src={import.meta.env.BASE_URL + 'icons/sun.webp'} alt="" width="100" height="67" />
            Steady
          </div>
          <div aria-live="polite" aria-atomic="true">
            {alert && <p className="notice" title={alert}>
              <span aria-hidden="true">{audioFailed ? t.noSound : t.noMic}</span>
              <span className="sr-only">{alert}</span>
            </p>}
          </div>
        </div>
        <div className="header-controls flex items-center">
          <button className="tool language" onClick={() => changeLocale(nextLocale)} lang={nextLocale}>
            <Globe aria-hidden="true" />
            {nextLocale === 'ml-IN' ? 'മലയാളം' : 'English'}
          </button>
          <button className="tool sound" aria-label={soundLabel}
            title={audioFailed ? t.audioUnavailable : soundLabel} onClick={toggleSound}>
            <SoundIcon aria-hidden="true" />
            <span>{soundLabel}</span>
          </button>
          {toggleVoice && <button className="tool square voice" aria-label={voiceLabel}
            title={voiceLabel} onClick={toggleVoice}>
            <VoiceIcon className={listening ? 'text-teal' : undefined} aria-hidden="true" />
          </button>}
          {toggleFamily && <button id="toggle-family" className="tool square chart-toggle" aria-label={t.family}
            title={t.family + ' (Shift + D)'} aria-keyshortcuts="Shift+D" aria-expanded={familyOpen} aria-controls={familyOpen ? 'family' : undefined}
            onClick={toggleFamily}>
            <ChartNoAxesColumn aria-hidden="true" strokeWidth={3} />
          </button>}
        </div>
      </div>
    </header>
  )
}
