import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(5000)
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      sessionStorage.setItem('unexpected-capture', 'yes')
      throw new Error('Seated feet and hands should never request media')
    }
  })
  await page.goto('/')
  await page.locator('.sound').press('Enter')
})

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => [
    sessionStorage.getItem('unexpected-capture'), localStorage.getItem('steady:journal:v1'),
  ])).toEqual([null, null])
})

async function checkControls(page: Page) {
  await expect(page.locator('main h1')).toBeFocused()
  await expect(page.locator('main .help-button')).toBeInViewport({ ratio: 1 })
  const clipped = await page.locator('main button').evaluateAll(buttons => buttons.filter(button => {
    const r = button.getBoundingClientRect()
    return r.width < 48 || r.height < 48 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight
  }).map(button => button.textContent))
  expect(clipped).toEqual([])
}

for (const language of ['en', 'ml']) {
  test('seated steps wait for a personal check and finish without standing in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const enter = (selector: string) => page.locator(selector).press('Enter')
    if (language === 'ml') await enter('.language')
    await enter('.mode-card.practice')
    await enter('.open-feet')
    await expect(page.locator('main h1')).toHaveText(language === 'ml' ? 'കാലും കൈയും' : 'Feet and hands')
    await page.evaluate(() => document.fonts.ready)
    const instructions = await page.locator('.feet-steps li').allTextContents()
    await enter('.start-feet')
    for (const [i, movement] of ['toes', 'heels', 'hands'].entries()) {
      const illustration = page.locator('.move-illustration .seated-motion')
      await expect(illustration).toHaveAttribute('data-movement', movement)
      await expect(page.locator('main h1')).toHaveText(instructions[i])
      await expect(page.locator('main h1')).toHaveAccessibleDescription(/.+/)
      expect(await illustration.evaluate(svg => svg.getAnimations({ subtree: true }).length)).toBe(0)
      await checkControls(page)
      await page.clock.fastForward(9000)
      await expect(page.getByRole('timer')).toHaveText('00:01')
      await page.clock.fastForward(1000)
      await expect(page.locator('.feet-check h1')).toHaveText(language === 'ml' ? 'ഇപ്പോഴും സുഖമാണോ?' : 'Do you still feel well?')
      await expect(page.locator('.move-illustration, [role=timer]')).toHaveCount(0)
      await page.clock.fastForward(120_000)
      await checkControls(page)
      await enter('.continue-feet')
    }
    await expect(page.locator('.feet-done')).toBeVisible()
    await page.clock.fastForward(120_000)
    await checkControls(page)
    await enter('.feet-done .primary')
    await expect(page.locator('.home-view')).toBeVisible()
  })
}

test('advice returns to its source, hiding pauses the step, and Stop and Help end movement', async ({ page }) => {
  const enter = (selector: string) => page.locator(selector).press('Enter')
  await enter('.mode-card.practice')
  await enter('.coach-begin')
  await enter('[data-pattern=gettingUp]')
  await enter('.open-feet')
  await enter('.feet-intro .square')
  await expect(page.locator('#advice-copy')).toContainText('blood pressure')
  await enter('.open-feet')
  await enter('.start-feet')
  const timer = page.getByRole('timer')
  await page.clock.fastForward(3000)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await page.clock.fastForward(60_000)
  await expect(timer).toHaveText('00:07')
  await expect(page.locator('.move-illustration .seated-motion')).toHaveCount(0)
  await page.getByRole('button', { name: 'Resume' }).press('Enter')
  await page.clock.fastForward(2000)
  await page.getByRole('button', { name: 'Pause' }).press('Enter')
  await page.clock.fastForward(60_000)
  await expect(timer).toHaveText('00:05')
  await enter('.stop-feet')
  await enter('.feet-done .primary')
  await enter('.mode-card.practice')
  await enter('.open-feet')
  await enter('.start-feet')
  await enter('.feet-session .help-button')
  await page.clock.fastForward(60_000)
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.seated-motion, .feet-session, [role=timer]')).toHaveCount(0)
})

test('a tap aimed at Stop at the 10-second boundary still stops and never advances', async ({ page }) => {
  for (const [width, height] of [[680, 410], [568, 320], [375, 667], [390, 844], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    for (const locale of ['en', 'ml']) {
      if (!(await page.locator('html').getAttribute('lang'))?.startsWith(locale))
        await page.locator('.language').press('Enter')
      for (const selector of ['.mode-card.practice', '.open-feet', '.start-feet'])
        await page.locator(selector).press('Enter')
      await page.evaluate(() => document.fonts.ready)
      await page.clock.fastForward(9_999)
      const stop = page.locator('.stop-feet')
      const help = page.locator('main .help-button')
      const before = (await stop.boundingBox())!
      const helpBox = await help.boundingBox()
      await page.clock.fastForward(1)
      await expect(page.locator('.continue-feet')).toBeVisible()
      expect(await help.boundingBox()).toEqual(helpBox)
      expect((await stop.boundingBox())!.y).toBe(before.y)
      expect((await page.locator('.continue-feet').boundingBox())!.y).toBeLessThan(before.y)
      await page.mouse.click(before.x + before.width / 2, before.y + 8)
      await expect(page.locator('.feet-done')).toBeVisible()
      await page.locator('.feet-done .primary').press('Enter')
    }
  }
})
