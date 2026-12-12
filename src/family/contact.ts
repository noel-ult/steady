import type { Locale } from '../accessibility/audio'

export type Channel = 'sms' | 'whatsapp'
export interface Contact { name: string, phone: string, channel: Channel }

export const CONTACT_KEY = 'steady:family:v1'

export function normalizePhone(value: string) {
  const compact = value.replace(/[\s().-]/g, '')
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null
}

export function readContact(): Contact | null {
  try {
    const input: unknown = JSON.parse(localStorage.getItem(CONTACT_KEY) ?? 'null')
    if (!input || typeof input !== 'object') return null
    const { name, phone, channel } = input as Partial<Contact>
    if (typeof name !== 'string' || !name.trim() || name.length > 40 ||
      typeof phone !== 'string' || normalizePhone(phone) !== phone ||
      (channel !== 'sms' && channel !== 'whatsapp')) return null
    return { name, phone, channel }
  } catch { return null }
}

export function saveContact(value: Contact | null) {
  try {
    if (value) localStorage.setItem(CONTACT_KEY, JSON.stringify(value))
    else localStorage.removeItem(CONTACT_KEY)
    return true
  } catch {
    return false
  }
}

export function messageLink(contact: Contact, text: string, apple = false) {
  const encoded = encodeURIComponent(text)
  return contact.channel === 'whatsapp'
    ? 'https://wa.me/' + contact.phone.slice(1) + '?text=' + encoded
    : 'sms:' + contact.phone + (apple ? '' : '?body=' + encoded)
}

export function loadPreference(key: 'locale'): Locale
export function loadPreference(key: 'sound'): boolean
export function loadPreference(key: 'sound' | 'locale') {
  let value: string | null = null
  try { value = localStorage.getItem('steady:' + key) } catch { /* Keep defaults */ }
  return key === 'locale' ? (value === 'ml-IN' ? 'ml-IN' : 'en-IN') : value !== 'false'
}

export function remember(key: 'locale' | 'sound', value: Locale | boolean) {
  try { localStorage.setItem('steady:' + key, String(value)) } catch { /* Keep session preferences */ }
}
