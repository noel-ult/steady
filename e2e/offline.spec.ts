import { expect, test } from '@playwright/test'

test('the shell, both languages and all spoken cues survive an uncached camera offline', async ({ page, context }) => {
  await page.goto('/')
  const family = page.locator('#toggle-family')
  await family.click()
  await expect(page.getByText('Activities and audio saved')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Camera files saved')).toBeVisible({ timeout: 15_000 })
  await family.click()
  await page.getByRole('button', { name: 'Sound on' }).click()
  await page.getByRole('button', { name: 'മലയാളം' }).click()
  // Simulate eviction of the optional offline model without touching the core PWA.
  await context.setOffline(true)
  expect(await page.evaluate(() => caches.delete('steady-vision-v1'))).toBe(true)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ml-IN')
  await expect(page.locator('h1')).toHaveText('ഇപ്പോൾ എങ്ങനെയുണ്ട്?')
  await expect(page.getByRole('button', { name: 'ശബ്ദം ഓഫ്' })).toBeVisible()
  await page.locator('.mode-card.practice').click()
  await page.locator('main .action.primary').click()
  await expect(page.locator('h1')).toHaveText('അക്ഷരത്തിലേക്ക് നോക്കൂ')
  await page.locator('main .help-button').click()
  await expect(page.getByRole('link', { name: /112/ })).toHaveAttribute('href', 'tel:112')
  await page.locator('button.secondary').click()
  await page.locator('.mode-card.standing').click()
  await page.getByRole('button', { name: 'ഒന്നു നടക്കാൻ', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('നടത്തം')
  await page.locator('main .action.secondary').click()
  await page.getByRole('button', { name: 'English' }).click()
  await family.click()
  await expect(page.getByText('Camera files unavailable offline')).toBeVisible()
  await expect(page.getByText('Activities and audio saved')).toBeVisible()
  const durations = await page.evaluate(async () => {
    const ctx = new AudioContext()
    const cues = ['home', 'prepare', 'focus', 'rest', 'slower', 'feet', 'settle',
      'steady', 'rise', 'complete', 'unwell', 'urgent', 'send', 'choose', 'water', 'medicine', 'restroom', 'walk']
    const decoded: number[] = []
    for (const language of ['en-IN', 'ml-IN']) {
      for (const cue of cues) {
        const response = await fetch('/audio/' + language + '/' + cue + '.mp3')
        const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
        decoded.push(buffer.duration)
      }
    }
    await ctx.close()
    return decoded
  })
  expect(durations).toHaveLength(36)
  expect(Math.min(...durations)).toBeGreaterThan(0.1)
})
