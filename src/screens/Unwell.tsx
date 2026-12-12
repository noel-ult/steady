import { useState } from 'react'
import { Copy as CopyIcon, MessageCircleMore, Phone } from 'lucide-react'
import type { Copy } from '../accessibility/translations'
import type { Cue } from '../accessibility/audio'
import { type Contact, messageLink } from '../family/contact'
import { Horizon } from '../components/Horizon'
import { Repeat } from '../components/Repeat'

function Draft({ t }: { t: Copy }) {
  const [status, setStatus] = useState<'copy' | 'copied' | 'selectText'>('copy')
  return (
    <div className="message-fallback">
      <p className="detail">{t.noApp}</p>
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

export function Unwell({ t, contact, home, speak }: {
  t: Copy, contact: Contact | null, home: () => void, speak?: (cue: Cue) => void
}) {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const needsCopy = apple && contact?.channel === 'sms'
  return (
    <div className="activity unwell-view">
      <h1 tabIndex={-1}>{t.safe}</h1>
      <p className="instruction">{t.dizzy}</p>
      <Horizon />
      {contact ? (
        <div className="contact-actions">
          {needsCopy && <Draft t={t} key={t.draft} />}
          <a className="action primary" href={messageLink(contact, t.draft, apple)}
            onClick={() => { if (!needsCopy) speak?.('send') }} rel="noreferrer">
            <MessageCircleMore aria-hidden="true" /> {t.message}
          </a>
          <p className="detail">{needsCopy ? t.paste : t.send}</p>
          <a className="action secondary" href={'tel:' + contact.phone}>
            <Phone aria-hidden="true" /> {t.call}
          </a>
          <p className="detail contact-identity"><bdi>{contact.name}</bdi> · <bdi>{contact.phone}</bdi></p>
        </div>
      ) : <p className="instruction no-contact">{t.noContact}</p>}
      <div className="emergency">
        <a className="action urgent" href="tel:112" aria-describedby="warning"><Phone aria-hidden="true" /> {t.emergency}</a>
        <div className="emergency-warning">
          <p id="warning">{t.urgent}</p>
          {speak && <Repeat label={t.repeat} onClick={() => speak('urgent')} />}
        </div>
      </div>
      <button className="action secondary" onClick={home}>{t.home}</button>
      {contact && !needsCopy && <Draft t={t} key={t.draft} />}
    </div>
  )
}
