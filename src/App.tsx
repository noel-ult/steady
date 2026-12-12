import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Header } from './components/Header'
import { Home } from './screens/Home'
import { Practice } from './screens/Practice'
import { Standing } from './screens/Standing'
import { Unwell } from './screens/Unwell'
import { FamilyView } from './screens/FamilyView'
import { modeFor } from './session/machine'
import { useSession } from './session/useSession'
import { useGuidance } from './accessibility/useGuidance'
import { strings } from './accessibility/translations'
import { CONTACT_KEY, readContact, saveContact, type Contact } from './family/contact'

export function App() {
  const { session, send, history } = useSession()
  const guidance = useGuidance(session, send)
  const { locale, voiceEnabled, sound, repeat } = guidance
  const t = strings[locale]
  const mode = modeFor(session.phase)
  const [showFamily, setShowFamily] = useState(false)
  const [contact, setContact] = useState(readContact)
  const volatileContact = useRef(false)
  useEffect(() => {
    function refresh() {
      if (!volatileContact.current) setContact(readContact())
    }
    function changed(event: StorageEvent) {
      if (event.key === CONTACT_KEY || event.key === null) refresh()
    }
    window.addEventListener('storage', changed)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])
  const familyAllowed = mode === 'home' || mode === 'practice'
  const familyOpen = familyAllowed && showFamily
  const screen = session.phase === 'rest' ? 'focus' :
    session.phase === 'settle' || session.phase === 'check' ? 'feet' : session.phase
  const previous = useRef({ familyOpen, screen })
  const main = useRef<HTMLElement>(null)
  const activePractice = screen === 'focus'
  const [startedWithPanel, setStartedWithPanel] = useState(false)

  useLayoutEffect(() => {
    if (!familyAllowed) setShowFamily(false)
    if (previous.current.screen !== screen) {
      if (activePractice) setStartedWithPanel(familyOpen)
      main.current?.querySelector('h1')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (familyOpen !== previous.current.familyOpen) {
      const heading = document.getElementById(familyOpen ? 'family-heading' : 'toggle-family')
      const narrow = window.matchMedia('(max-width: 67.99rem)').matches
      if (!familyOpen || !activePractice || !narrow) heading?.focus({ preventScroll: true })
      if (familyOpen && narrow && !activePractice)
        document.getElementById('family')?.scrollIntoView({ block: 'start' })
      else if (!familyOpen) window.scrollTo(0, 0)
    }
    previous.current = { screen, familyOpen }
  }, [screen, familyOpen, familyAllowed, activePractice])

  function save(value: Contact | null) {
    setContact(value)
    const persisted = saveContact(value)
    volatileContact.current = !persisted
    return persisted
  }

  return (
    <div className="app" lang={locale} data-mode={mode} onClickCapture={guidance.unlock}
      onKeyDown={event => { if (familyOpen && event.key === 'Escape') setShowFamily(false) }}>
      <Header
        locale={locale} changeLocale={guidance.changeLocale}
        sound={sound} toggleSound={guidance.toggleSound}
        familyOpen={familyOpen} toggleFamily={familyAllowed ? () => setShowFamily(!showFamily) : undefined}
        listening={guidance.listening} toggleVoice={voiceEnabled && mode !== 'unwell' ? guidance.toggleVoice : undefined}
      />
      {guidance.audioFailed && <p className="notice" role="status">{t.audioUnavailable}</p>}
      {guidance.voiceFailed && mode !== 'unwell' && <p className="notice" role="status">{t.voiceError}</p>}
      <div className={'workspace' + (familyOpen ? ' with-family' : '') + (activePractice ? (startedWithPanel ? ' split-target' : ' fixed-target') : '')}>
        <main ref={main}>
          {mode === 'home' && <Home t={t} choose={type => send({ type })} />}
          {mode === 'practice' && <Practice t={t} history={familyOpen ? history : undefined} session={session} send={send} repeat={sound ? repeat : undefined} />}
          {mode === 'standing' && <Standing t={t} session={session} send={send} repeat={sound ? repeat : undefined} />}
          {mode === 'unwell' && <Unwell t={t} contact={contact} home={() => send({ type: 'home' })} speak={sound ? repeat : undefined} />}
        </main>
        {familyOpen && <FamilyView t={t} session={session} history={history} close={() => setShowFamily(false)} unwell={() => send({ type: 'unwell' })}
          toggleCoaching={() => send({ type: 'coaching' })} contact={contact} save={save}
          voiceAvailable={guidance.voiceAvailable} voiceFailed={guidance.voiceFailed}
          listening={voiceEnabled} toggleVoice={guidance.toggleVoice} />}
      </div>
    </div>
  )
}
