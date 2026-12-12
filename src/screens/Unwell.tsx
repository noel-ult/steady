import { useEffect, useState } from 'react'
import { Copy as CopyIcon, House, MessageCircleMore, Phone, Volume2, BookOpen } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import type { Cue } from '../accessibility/audio'
import { type Contact, messageLink } from '../family/contact'
import { Horizon } from '../components/Horizon'
import { Repeat } from '../components/Repeat'

function Draft({ t, needsCopy }: { t: Copy, needsCopy: boolean }) {
  const [status, setStatus] = useState<'copy' | 'copied' | 'selectText'>('copy')
  return (
    <div className="message-fallback">
      <p className="detail">{needsCopy ? t.paste : t.noApp}</p>
      <p className="detail"><strong>{t.draft}</strong></p>
      {navigator.clipboard?.writeText && (
        <button className="copy" type="button" aria-live="polite" onClick={async () => {
          try {
            await navigator.clipboard.writeText(t.draft)
            setStatus('copied')
          } catch { setStatus('selectText') }
        }}>
          <CopyIcon aria-hidden="true" /> {t[status]}
        </button>
      )}
    </div>
  )
}

function Orientation({ t }: { t: Copy }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const hour = now.getHours()
  const period = hour < 5 || hour >= 21 ? t.night : hour < 12 ? t.morning : hour < 17 ? t.afternoon : t.evening
  return <p className="orientation" id="orientation">{t.weekdays[now.getDay()]} {period}</p>
}

export function Unwell({ t, contact, home, speak, quiet }: {
  t: Copy, contact: Contact | null, home: () => void, speak?: (cue: Cue) => void, quiet: () => void
}) {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const needsCopy = apple && contact?.channel === 'sms'
  const [restOpen, setRestOpen] = useState(false)
  const RestIcon = speak ? Volume2 : BookOpen
  return (
    <div className="activity unwell-view">
      <Orientation t={t} />
      <h1 tabIndex={-1} aria-describedby="orientation">{t.safe}</h1>
      <p className="instruction">{t.dizzy}</p>
      <Horizon />
      {contact ? (
        <div className="contact-actions">
          <a className="action primary" href={messageLink(contact, t.draft, apple)}
            onClick={quiet} rel="noreferrer" aria-describedby="send-instructions">
            <MessageCircleMore aria-hidden="true" /> {t.message}
          </a>
          <p id="send-instructions" className="detail">{needsCopy ? t.copyFirst : t.send}</p>
          <a className="action secondary" href={'tel:' + contact.phone} onClick={quiet}>
            <Phone aria-hidden="true" /> {t.call}
          </a>
          <p className="detail contact-identity"><bdi>{contact.name}</bdi> · <bdi>{contact.phone}</bdi></p>
        </div>
      ) : <p className="instruction no-contact">{t.noContact}</p>}
      <div className="emergency">
        <a className="action urgent" href="tel:112" onClick={quiet} aria-describedby="warning"><Phone aria-hidden="true" /> {t.emergency}</a>
        <div className="emergency-warning">
          <p id="warning">{t.urgent}</p>
          {speak && <Repeat label={t.repeat} onClick={() => speak('urgent')} />}
        </div>
      </div>
      <button type="button" className="action rest-support" aria-expanded={restOpen}
        aria-controls="rest-description" onClick={() => {
          if (restOpen) quiet()
          else speak?.('quietRest')
          setRestOpen(!restOpen)
        }}>
        <RestIcon aria-hidden="true" />{restOpen ? t.close : t.calmSteps}
      </button>
      <p id="rest-description" className="detail" hidden={!restOpen}>{t.quietRest}</p>
      {contact && needsCopy && <Draft t={t} needsCopy key={t.draft} />}
      <button className="action secondary" onClick={home}><House aria-hidden="true" />{t.home}</button>
      {contact && !needsCopy && <Draft t={t} needsCopy={false} key={t.draft} />}
    </div>
  )
}
