import { useLayoutEffect, useRef, useState } from 'react'
import type { Copy } from '../accessibility/translations'
import { normalizePhone, type Contact } from '../family/contact'

export function ContactForm({ t, contact, save }: {
  t: Copy, contact: Contact | null, save: (value: Contact | null) => boolean
}) {
  const [status, setStatus] = useState<keyof Copy | null>(null)
  const [confirm, setConfirm] = useState(false)
  const confirmation = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (status === 'saved' || status === 'cleared' || status === 'storageError') {
      confirmation.current?.focus()
    }
  }, [status])
  return (
    <section>
      <h3>{t.contact}</h3>
      <p className="panel-note">{t.device}</p>
      <form key={JSON.stringify(contact)} className="contact-form" autoComplete="off"
        onChange={() => { setStatus(null); setConfirm(false) }}
        onSubmit={event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          const name = String(form.get('name') ?? '').trim()
          const phone = normalizePhone(String(form.get('phone') ?? ''))
          const channel = form.get('channel') === 'whatsapp' ? 'whatsapp' : 'sms'
          if (!name || !phone) {
            const input = event.currentTarget.elements.namedItem(!name ? 'name' : 'phone')
            if (input instanceof HTMLInputElement) input.focus()
            setStatus(!name ? 'invalidName' : 'invalid')
            return
          }
          setStatus(save({ name, phone, channel }) ? 'saved' : 'storageError')
          setConfirm(false)
        }}>
        <label>{t.name}
          <input type="text" name="name" maxLength={40} defaultValue={contact?.name} aria-invalid={status === 'invalidName'} />
        </label>
        <label>{t.phone}
          <input type="tel" name="phone" dir="ltr" placeholder="+91 …" maxLength={24} defaultValue={contact?.phone} aria-invalid={status === 'invalid'} />
        </label>
        <label>{t.channel}
          <select name="channel" defaultValue={contact?.channel ?? 'sms'}>
            <option value="sms">SMS</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
        </label>
        {confirm ? <div className="action-row">
          <button type="button" className="action urgent" onClick={() => {
            setStatus(save(null) ? 'cleared' : 'storageError')
            setConfirm(false)
          }}>{t.confirm}</button>
          <button type="button" className="action secondary" onClick={() => setConfirm(false)}>{t.cancel}</button>
        </div> : <div className="action-row">
          <button className="action primary" type="submit">{t.save}</button>
          {contact && <button type="button" className="action secondary" onClick={() => setConfirm(true)}>{t.clear}</button>}
        </div>}
        <p ref={confirmation} tabIndex={-1} role="status" className="form-status">{status && t[status]}</p>
      </form>
    </section>
  )
}
