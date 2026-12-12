import { expect, test, type Page } from '@playwright/test'

const draft = encodeURIComponent('Please call me now. I need help.')
const number = '+12025550123' // Reserved fictional number. Never follow the links.

async function saveContact(page: Page, channel: 'sms' | 'whatsapp') {
  await page.locator('#toggle-family').click()
  await page.getByLabel('Name', { exact: true }).fill('Family')
  await page.getByLabel('Phone with country code').fill('+1 (202) 555-0123')
  await page.getByLabel('Message via').selectOption(channel)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.form-status')).toHaveText('Family contact saved on this device.')
  await expect(page.locator('.form-status')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('#toggle-family')).toBeFocused()
}

test('validates a contact, opens help with an SMS draft and observes another tab clearing it', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const toggle = page.locator('#toggle-family')
  await toggle.click()
  await expect(page.locator('#family-heading')).toBeFocused()
  const submit = page.getByRole('button', { name: 'Save', exact: true })
  await submit.click()
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused()
  await page.getByLabel('Name', { exact: true }).fill('Family')
  await page.getByLabel('Phone with country code').fill('123')
  await submit.click()
  await expect(page.getByLabel('Phone with country code')).toBeFocused()
  await expect(page.locator('.form-status')).toContainText('country code')
  await page.keyboard.press('Escape')
  await saveContact(page, 'sms')
  await page.reload()
  await page.locator('.mode-card.unwell').click()
  const message = page.getByRole('link', { name: 'Message family' })
  await expect(message).toHaveAttribute('href', 'sms:' + number + '?body=' + draft)
  // Prevent the external navigation. Check that the handoff stops prompts
  // without sending the draft or starting a call.
  await message.evaluate(link => link.addEventListener('click', event => event.preventDefault(), { once: true }))
  const audio: string[] = []
  page.on('request', request => {
    if (request.url().endsWith('/send.mp3') && !request.serviceWorker()) audio.push(request.url())
  })
  await message.click()
  expect(audio).toEqual([])
  await expect(page.getByRole('link', { name: 'Call family' })).toHaveAttribute('href', 'tel:' + number)
  await expect(page.locator('main')).toContainText('Tap Send in the next app.')
  const other = await context.newPage()
  await other.goto('/')
  await other.locator('#toggle-family').click()
  await other.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(message).toBeVisible()
  await other.getByRole('button', { name: 'Clear contact?' }).click()
  await expect(other.locator('.form-status')).toHaveText('Family contact cleared.')
  await expect(message).toHaveCount(0)
  await expect(page.locator('main')).toContainText('No family contact saved.')
  await expect(page.locator('a[href^="tel:"]')).toHaveAttribute('href', 'tel:112')
})

test('WhatsApp handoff includes the selected language, no telemetry or extra data', async ({ page }) => {
  await page.goto('/')
  await saveContact(page, 'whatsapp')
  await page.locator('.language').click()
  await page.locator('.mode-card.unwell').click()
  const text = 'ദയവായി എന്നെ ഇപ്പോൾ വിളിക്കൂ. സഹായം വേണം.'
  const message = page.getByRole('link', { name: 'കുടുംബത്തിന് സന്ദേശം' })
  await expect(message).toHaveAttribute('href', 'https://wa.me/12025550123?text=' + encodeURIComponent(text))
  await expect(page.locator('.message-fallback')).toContainText(text)
})

test('Apple SMS keeps the emergency link reachable and explains copying a draft', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' }))
  await page.goto('/')
  await saveContact(page, 'sms')
  await page.locator('.mode-card.unwell').click()
  await expect(page.getByRole('link', { name: 'Message family' })).toHaveAttribute('href', 'sms:' + number)
  await expect(page.locator('.message-fallback')).toContainText(decodeURIComponent(draft))
  await expect(page.locator('main')).toContainText('Paste the message in the next app, then tap Send.')
  await expect(page.getByRole('button', { name: 'Copy message' })).toBeVisible()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.locator('.language').click()
  await expect(page.locator('a[href="tel:112"]')).toBeInViewport({ ratio: 0.99 })
})

test.describe('local orientation and expiry', () => {
  test.use({ timezoneId: 'Asia/Kolkata' })

  test('shows the local day and period in both languages without inferring a location', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-12T11:59:35+05:30') })
    await page.goto('/')
    await page.locator('.mode-card.unwell').click()
    const orientation = page.locator('.orientation')
    await expect(orientation).toHaveText('Saturday morning')
    await page.clock.fastForward(65_000)
    await expect(orientation).toHaveText('Saturday afternoon')
    await page.locator('.language').click()
    await expect(orientation).toHaveText('ശനിയാഴ്ച ഉച്ചയ്ക്ക്')
    await page.clock.fastForward(13 * 3600_000)
    await expect(orientation).toHaveText('ഞായറാഴ്ച രാത്രി')
    await expect(page.locator('main [role=timer]')).toHaveCount(0)
  })

  test('the seventh day and baseline expire at local midnight with the drawer open', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-12T23:59:35+05:30') })
    await page.addInitScript(() => {
      localStorage.setItem('steady:journal:v1', JSON.stringify({
        baselineDay: '2026-12-06', baseline: 2.5,
        days: [{ day: '2026-12-06', sessions: 1, seconds: 120, trackedSeconds: 115, reductions: 1 }],
      }))
    })
    await page.goto('/')
    await page.locator('#toggle-family').click()
    const log = page.locator('.practice-log')
    await expect(log).toContainText('2026-12-06')
    await expect(log).toContainText('2.5 °/s')
    await page.clock.fastForward(30_000)
    await expect(log).toContainText('No practices saved')
    expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
  })
})
