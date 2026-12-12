import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function checkScreen(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  const { overflow, tooSmall } = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    tooSmall: Array.from(document.querySelectorAll('button, a, input, select'))
      .filter(e => {
        const { width, height } = e.getBoundingClientRect()
        return width > 0 && height > 0 && (width < 48 || height < 48)
      }).map(e => e.outerHTML.substring(0, 100)),
  }))
  expect(overflow, name).toBeLessThanOrEqual(0)
  expect(tooSmall, name).toEqual([])
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map(v => ({ rule: v.id, nodes: v.nodes.map(n => n.target) })), name).toEqual([])
}

for (const language of ['en', 'ml']) {
  test('large text, touch targets and automated accessibility checks in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const client = await page.context().newCDPSession(page)
    await client.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
    await page.goto('/')
    if (language === 'ml') await page.locator('.language').click()
    await page.locator('.sound').click()
    const choices = page.locator('main button')
    await expect(choices).toHaveCount(3)
    await expect(choices.first()).toHaveClass(/unwell/)
    await checkScreen(page, 'home')
    await page.locator('#toggle-family').click()
    await checkScreen(page, 'family')
    await page.locator('.contact-form [name=name]').fill('Family')
    await page.locator('.contact-form [name=phone]').fill('+12025550123')
    await page.locator('.contact-form [type=submit]').click()
    await page.keyboard.press('Escape')
    await page.locator('.mode-card.practice').click()
    await checkScreen(page, 'prepare')
    await page.locator('main .action.primary').click()
    await checkScreen(page, 'focus')
    await page.locator('main .help-button').click()
    await checkScreen(page, 'help with contact')
    await page.locator('button.secondary').click()
    await page.locator('.mode-card.standing').click()
    await checkScreen(page, 'intentions')
    await page.locator('.intention').last().click()
    await checkScreen(page, 'standing')
  })
}

test('phone controls stay in view during practice and on help', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.locator('#toggle-family').click()
  await page.getByLabel('Name', { exact: true }).fill('Family')
  await page.getByLabel('Phone with country code').fill('+12025550123')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.locator('.language').click()
  await page.locator('.mode-card.practice').click()
  await page.locator('main .action.primary').click()
  await page.evaluate(() => document.fonts.ready)
  const help = page.locator('main .help-button')
  await expect(help).toBeInViewport({ ratio: 0.99 })
  await page.locator('#toggle-family').click()
  await expect(page.locator('.anchor-letter')).toBeInViewport({ ratio: 0.99 })
  await expect(help).toBeInViewport({ ratio: 0.99 })
  await help.click()
  await expect(page.locator('a[href^="sms:"]')).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('a[href="tel:112"]')).toBeInViewport({ ratio: 0.99 })
})
