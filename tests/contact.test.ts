import { afterEach, describe, expect, it, vi } from 'vitest'
import { messageLink, normalizePhone, readContact, saveContact, type Contact } from '../src/family/contact'

const person: Contact = { name:'Test', phone:'+12025550123', channel:'sms' }
afterEach(() => vi.unstubAllGlobals())

describe('local family handoff', () => {
  it('only accepts a single international phone number', () => {
    expect(normalizePhone('+1 202-555-0123')).toBe(person.phone)
    for (const input of ['112', '01234', '+0123456789', '+12025550123?body=hi', '+1+12345678', '+1234567890123456']) {
      expect(normalizePhone(input)).toBeNull()
    }
  })

  it('encodes a Malayalam draft and omits a body in the Apple SMS URI', () => {
    const text = 'വിളിക്കൂ & help?'
    expect(messageLink(person,text)).toBe('sms:+12025550123?body=' + encodeURIComponent(text))
    expect(messageLink(person,text,true)).toBe('sms:+12025550123')
    expect(messageLink({...person,channel:'whatsapp'},text)).toBe('https://wa.me/12025550123?text=' + encodeURIComponent(text))
  })

  it('handles malformed or inaccessible storage', () => {
    vi.stubGlobal('localStorage', { getItem:()=>JSON.stringify({...person,phone:'1?test'}), setItem:()=>{throw Error()} })
    expect(readContact()).toBeNull()
    expect(saveContact(person)).toBe(false)
    vi.stubGlobal('localStorage', { getItem:()=>'{broken' })
    expect(readContact()).toBeNull()
  })
})
