import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Header } from './components/Header'
import { Home } from './screens/Home'
import { Practice } from './screens/Practice'
import { Standing } from './screens/Standing'
import { Unwell } from './screens/Unwell'
import { FamilyView } from './screens/FamilyView'
import { MovementReport } from './screens/MovementReport'
import { modeFor } from './session/machine'
import { useSession } from './session/useSession'
import { useGuidance } from './accessibility/useGuidance'
import { strings } from './accessibility/translations'
import { CONTACT_KEY, readContact, saveContact, type Contact } from './family/contact'

export function App() {
  const [showFamily, setShowFamily] = useState(false)
  const [reportFrom, setReportFrom] = useState<'home' | 'done'>()
  const { session, send, history, reducedMotion, journal, logFailed, clearLog, report } = useSession(showFamily)
  const reportOpen = session.phase === reportFrom && !session.demo
  const guidance = useGuidance(session, intent => {
    if (reportOpen && intent.type === 'home') {
      setReportFrom(undefined)
      setShowFamily(false)
    }
    send(intent)
  }, reportOpen)
  const { locale, voiceEnabled, sound, repeat } = guidance
  const t = strings[locale]
  const mode = modeFor(session.phase)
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
  const familyAllowed = !reportOpen && (mode === 'home' || mode === 'practice')
  const familyOpen = familyAllowed && showFamily
  const screen = reportOpen ? 'report' : session.phase === 'rest' ? 'focus' :
    session.phase === 'settle' || session.phase === 'check' ? 'buffer' : session.phase
  const previous = useRef({ familyOpen, screen })
  const main = useRef<HTMLElement>(null)
  const activePractice = screen === 'focus'
  const [startedWithPanel, setStartedWithPanel] = useState(false)
  const pointer = useRef<{ screen: string, x: number, y: number, time: number } | null>(null)

  // A double tap can hit a different control on the screen that just opened.
  // Never delay Help, a keyboard activation or a click from assistive technology.
  function activate(event: MouseEvent<HTMLDivElement>) {
    if (event.detail > 0 && event.target instanceof Element) {
      const control = event.target.closest('button, a')
      const last = pointer.current
      const { clientX: x, clientY: y, timeStamp: time } = event
      if (control && !control.matches('.help-button, .mode-card.unwell') &&
          last && last.screen !== screen && time - last.time < 450 &&
          Math.hypot(x - last.x, y - last.y) <= 22) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      pointer.current = control ? { screen, x, y, time } : null
    } else pointer.current = null
    guidance.unlock()
  }

  useEffect(() => {
    if (!familyAllowed && !reportOpen) return
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'Escape') return reportOpen ? setReportFrom(undefined) : setShowFamily(false)
      if (reportOpen) return
      if (!event.shiftKey || event.key.toLowerCase() !== 'd') return
      if (event.target instanceof HTMLElement && (event.target.isContentEditable ||
        event.target.closest('input, textarea, select, [role="textbox"]'))) return
      event.preventDefault()
      setShowFamily(open => !open)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [familyAllowed, reportOpen])

  useLayoutEffect(() => {
    if (!reportOpen) {
      setReportFrom(undefined)
      if (!familyAllowed) setShowFamily(false)
    }
    const changedScreen = previous.current.screen !== screen
    const narrow = window.matchMedia('(max-width: 67.99rem)').matches
    if (changedScreen && activePractice) setStartedWithPanel(familyOpen)
    // On a phone the panel follows the target. Keep the synthetic demo on its
    // face and mesh when started or reopened. Never scroll real practice away.
    const showDemoPanel = familyOpen && narrow && activePractice && session.demo
    if (previous.current.screen === 'report' && (screen === 'done' || (screen === 'home' && familyOpen))) {
      const launcher = document.querySelector<HTMLButtonElement>('.open-report')
      launcher?.focus({ preventScroll: true })
      launcher?.scrollIntoView({ block: 'center' })
    } else if (changedScreen && !showDemoPanel) {
      main.current?.querySelector('h1')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (showDemoPanel || (familyOpen && !previous.current.familyOpen && (!activePractice || !narrow))) {
      document.getElementById('family-heading')?.focus({ preventScroll: true })
      if (narrow) document.getElementById('family')?.scrollIntoView({ block: 'start' })
    } else if (!familyOpen && previous.current.familyOpen) {
      document.getElementById('toggle-family')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
    previous.current = { screen, familyOpen }
  }, [screen, familyOpen, familyAllowed, activePractice, session.demo, reportOpen])

  function save(value: Contact | null) {
    setContact(value)
    const persisted = saveContact(value)
    volatileContact.current = !persisted
    return persisted
  }

  return (
    <div className="app" lang={locale} data-mode={mode} onClickCapture={activate}>
      <Header
        locale={locale} changeLocale={guidance.changeLocale}
        audioFailed={guidance.audioFailed} voiceFailed={guidance.voiceFailed && mode !== 'unwell'}
        sound={sound} toggleSound={guidance.toggleSound}
        familyOpen={familyOpen} toggleFamily={familyAllowed ? () => setShowFamily(!showFamily) : undefined}
        listening={guidance.listening} toggleVoice={voiceEnabled && mode !== 'unwell' ? guidance.toggleVoice : undefined}
      />
      <div className={'workspace' + (familyOpen ? ' with-family' : '') + (activePractice ? (startedWithPanel ? ' split-target' : ' fixed-target') : '')}>
        <main ref={main}>
          {reportOpen && <MovementReport t={t} practice={report} fromFamily={reportFrom === 'home'}
            clearRounds={reportFrom === 'done' ? session.clearRounds : undefined}
            pairs={reportFrom === 'done' ? session.pairs : undefined}
            back={() => setReportFrom(undefined)} unwell={() => send({ type: 'unwell' })} />}
          {!reportOpen && mode === 'home' && <Home t={t} choose={type => send({ type })} />}
          {!reportOpen && mode === 'practice' && <Practice t={t} familyOpen={familyOpen} history={history} reducedMotion={reducedMotion}
            openReport={report && session.phase === 'done' ? () => setReportFrom('done') : undefined}
            session={session} send={send} repeat={sound ? repeat : undefined} />}
          {mode === 'standing' && <Standing t={t} session={session} send={send} listening={guidance.listening} repeat={sound ? repeat : undefined} />}
          {mode === 'unwell' && <Unwell t={t} contact={contact} home={() => send({ type: 'home' })} speak={sound ? repeat : undefined} quiet={guidance.quiet} />}
        </main>
        {familyOpen && <FamilyView t={t} session={session} history={history} close={() => setShowFamily(false)} unwell={() => send({ type: 'unwell' })}
          openReport={() => setReportFrom('home')} hasReport={!!report}
          toggleDemo={() => send({ type: 'demo' })} reducedMotion={reducedMotion} journal={journal} logFailed={logFailed} clearLog={clearLog}
          toggleCoaching={() => send({ type: 'coaching' })} contact={contact} save={save}
          voiceAvailable={guidance.voiceAvailable} voiceFailed={guidance.voiceFailed}
          listening={voiceEnabled} toggleVoice={guidance.toggleVoice} />}
      </div>
    </div>
  )
}
