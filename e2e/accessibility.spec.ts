import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { reachPracticeSetup } from './coachFlow'
import { cameraReadings } from './cameraReadings'

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } })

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
  test('the main guide stays accessible with camera, keyboard and 200% text in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.clock.install()
    await cameraReadings(page, 'position')
    const client = await page.context().newCDPSession(page)
    await client.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
    const enter = (selector: string) => page.locator(selector).first().press('Enter')
    await page.goto('/')
    if (language === 'ml') await enter('.language')
    await enter('.mode-card.practice')
    await enter('.switch-row')
    await expect(page.locator('.live-angles')).toBeVisible()
    await checkScreen(page, 'live portrait')
    await enter('.live-start')
    await expect(page.locator('.guide-look .face-mesh')).toBeVisible()
    await checkScreen(page, 'picture with camera')
    await enter('.guide-pause')
    await checkScreen(page, 'picture paused')
    await enter('.guide-pause')
    await expect(page.locator('.live-portrait')).toHaveCount(0)
    await checkScreen(page, 'picture without camera')
    await enter('.guide-next')
    await checkScreen(page, 'picture recall')
    await enter('.picture-choice')
    await checkScreen(page, 'comfort question')
    await enter('.guide-stop')
    await checkScreen(page, 'session result')
  })

  test('large text, touch targets and automated accessibility checks in ' + language, async ({ page }) => {
    await page.clock.install()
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
    await reachPracticeSetup(page, checkScreen)
    await checkScreen(page, 'prepare')
    await page.locator('.movement-option').first().click()
    await page.locator('main .action.primary').click()
    await checkScreen(page, 'focus')
    await page.clock.fastForward(30_100)
    await expect(page.locator('.clarity-view')).toBeVisible()
    await checkScreen(page, 'clarity')
    await page.locator('main .help-button').click()
    await checkScreen(page, 'help with contact')
    await page.locator('button.secondary').click()
    await page.locator('.mode-card.standing').click()
    await checkScreen(page, 'intentions')
    await page.getByRole('button', { name: language === 'en' ? 'Walk around' : 'ഒന്നു നടക്കാൻ' }).click()
    const well = page.locator('.seated-review .action.primary')
    await expect(well).toBeVisible()
    await checkScreen(page, 'seated self-check')
    // At 200% text, scrolling both buttons into view puts their centres at
    // the same pixel. Make a distinct tap regardless of how fast axe runs.
    await well.click({ position: { x: 38, y: 24 } })
    await expect(page.getByRole('timer')).toBeVisible()
    await checkScreen(page, 'standing')
    await page.clock.fastForward(30_100)
    const ready = page.locator('.standing-choice button')
    await expect(ready).toBeVisible()
    await checkScreen(page, 'readiness')
    await ready.click()
    await expect(page.locator('.rising-view')).toBeVisible()
    await checkScreen(page, 'rise')
    await page.clock.fastForward(14_100)
    await expect(page.locator('.after-rise')).toBeVisible()
    await checkScreen(page, 'after rising')
  })
}

test('four intentions and both exits fit on small phones and laptops with sound on', async ({ page }) => {
  await page.goto('/')
  await page.locator('.mode-card.standing').click()
  for (const language of ['en', 'ml']) {
    if (language === 'ml') await page.locator('.language').click()
    await expect(page.locator('.intention')).toHaveText(language === 'en'
      ? ['Water', 'Medicine', 'Restroom', 'Walk around']
      : ['വെള്ളം', 'മരുന്ന്', 'ശുചിമുറി', 'ഒന്നു നടക്കാൻ'])
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      await expect(page.locator('.choose-title .repeat')).toBeInViewport({ ratio: 0.99 })
      await expect(page.locator('main .help-button')).toBeInViewport({ ratio: 0.99 })
      const buttons = await page.locator('.choose-view button').evaluateAll(items => items.map(item => {
        const { width, height } = item.getBoundingClientRect()
        return Math.min(width, height)
      }))
      expect(buttons).toHaveLength(7)
      expect(Math.min(...buttons)).toBeGreaterThanOrEqual(48)
    }
  }
})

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
  await reachPracticeSetup(page)
  await page.locator('.movement-option').last().click({ position: { x: 38, y: 24 } })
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
