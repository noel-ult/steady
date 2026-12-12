import { expect, test, type Page } from '@playwright/test'
import { cameraReadings } from './cameraReadings'

test.use({
  launchOptions: { args: [
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader', '--mute-audio',
  ] },
})

async function open(page: Page, language = 'en', camera = false) {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(5000)
  if (camera) await cameraReadings(page, 'position')
  else await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.requested = 'yes'
      throw new Error('Unexpected media request')
    }
  })
  await page.goto('/')
  if (language === 'ml') await page.locator('.language').press('Enter')
  await page.locator('.mode-card.practice').press('Enter')
  await page.locator('.single-guide').press('Enter')
  const welcome = page.locator('.coach-welcome')
  const choice = welcome.getByRole('button', { name: language === 'ml' ? 'രണ്ടു ചിത്രങ്ങൾ' : 'Two targets' })
  await expect(welcome.locator('.anchor-letter')).toBeVisible()
  await expect(choice).toHaveAttribute('aria-pressed', 'false')
  await choice.press('Enter')
  await expect(choice).toHaveAttribute('aria-pressed', 'true')
  await expect(welcome.locator('.anchor-letter')).toHaveCount(0)
  await expect(welcome.locator('.picture')).toHaveCount(2)
  await page.evaluate(() => document.fonts.ready)
}

async function prepare(page: Page) {
  await page.locator('.taught-exercise').press('Enter')
  await expect(page.locator('.coach-target .picture')).toHaveCount(2)
  await expect(page.locator('.anchor-letter, [role=timer]')).toHaveCount(0)
  await page.locator('.target-clear').press('Enter')
  await expect(page.locator('.prepare .movement-option')).toHaveCount(0)
  await expect(page.locator('.prepare .switch-row')).not.toBeChecked()
  await expect(page.locator('.prepare .primary')).toBeEnabled()
}

function geometry(page: Page) {
  return page.locator('main .picture, main .help-button').evaluateAll(els => els.map(el => {
    const r = el.getBoundingClientRect()
    return [r.x, r.y + scrollY, r.width, r.height].map(Math.round)
  }))
}

test('the watch-only model looks at each new picture before its head follows', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'One target' }).press('Enter')
  await expect(page.locator('.coach-welcome .anchor-letter')).toBeVisible()
  await page.getByRole('button', { name: 'Two targets' }).press('Enter')
  await page.locator('.live-start').press('Enter')
  await expect(page.locator('.coach-example h1')).toHaveText('Just watch')
  const head = page.locator('.coach-example .coach-head')
  await expect(head).toHaveAttribute('data-fixed-gaze', 'false')
  const initial = await geometry(page)
  for (const [ms, target, eyes, yaw] of [
    [1500, 'sun', -15, 0], [4200, 'sun', -15, -15], [2000, 'leaf', 15, -15], [3900, 'leaf', 15, 15],
  ] as const) {
    await page.clock.fastForward(ms)
    await expect(head).toHaveAttribute('data-gaze-yaw', String(eyes))
    await expect(head).toHaveAttribute('data-yaw', String(yaw))
    await expect(page.locator('.picture.' + target)).toHaveAttribute('data-active', 'true')
    expect(await geometry(page)).toEqual(initial)
  }
  await page.clock.fastForward(120_000)
  await expect(page.locator('.control-example')).toHaveText('Watch again')
  await expect(page.locator('.practice-view, .anchor-letter, .face-mesh, [role=timer]')).toHaveCount(0)
  await page.locator('.coach-example .primary').press('Enter')
  await page.locator('.finish-guide').press('Enter')
  await expect(page.locator('.home-view')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-requested')
  expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
})

for (const language of ['en', 'ml']) {
  test('two timed targets stay fixed, wait for a check-in and never credit motion in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page, language)
    await expect(page.locator('.coach-welcome .switch-row')).toHaveCount(0)
    await page.locator('.live-start').press('Enter')
    await expect(page.locator('.coach-example canvas')).toHaveCount(0)
    await expect(page.locator('.coach-example .picture[data-active=true]')).toHaveCount(0)
    await prepare(page)
    await page.locator('.prepare .primary').press('Enter')
    const practice = page.locator('.practice-view')
    await expect(practice.locator('.blur-rest')).toHaveAccessibleName(language === 'ml' ? 'ചിത്രം മങ്ങി' : 'Picture is blurry')
    await expect(practice.locator('.help-button')).toBeInViewport({ ratio: .99 })
    const initial = await geometry(page)
    for (const [ms, cue] of [[0, 'sunEyes'], [4100, 'sunHead'], [5100, 'leafEyes'], [4100, 'leafHead'], [5100, 'restHead']] as const) {
      if (ms) await page.clock.fastForward(ms)
      await expect(practice).toHaveAttribute('data-shift-cue', cue)
      const target = cue.startsWith('sun') ? 'sun' : 'leaf'
      if (cue === 'restHead') await expect(practice.locator('.picture[data-active=true]')).toHaveCount(0)
      else await expect(practice.locator('.picture.' + target)).toHaveAttribute('data-active', 'true')
      await expect(practice.locator('.motion-count, .anchor-letter, .face-mesh')).toHaveCount(0)
      expect(await geometry(page)).toEqual(initial)
    }
    await page.clock.fastForward(120_000)
    await expect(page.locator('.clarity-view h1')).toHaveText(language === 'ml'
      ? 'രണ്ടു ചിത്രങ്ങളും വ്യക്തമായി കണ്ടോ?' : 'Did both pictures stay clear?')
    await expect(page.locator('.clarity-view .motion-count')).toHaveCount(0)
    await page.locator('.clarity-view .primary').press('Enter')
    await expect(practice).toHaveAttribute('data-shift-cue', 'sunEyes')
    await practice.locator('.blur-rest').press('Enter')
    await expect(page.locator('.finish .clear-count')).toHaveText('1')
    await expect(page.locator('.shift-targets, .motion-count, [role=timer]')).toHaveCount(0)
    await expect(page.locator('html')).not.toHaveAttribute('data-requested')
  })
}

test('a measured shift counts once, and loss interrupts the next head cue without moving targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, 'en', true)
  await prepare(page)
  await page.locator('.prepare .switch-row').press('Enter')
  // Virtual track startup is asynchronous. Only advance the script clock
  // in small steps until the first sample has reached the camera preview.
  await expect.poll(async () => {
    await page.clock.runFor(200)
    return page.locator('.prepare .mirror-portrait').isVisible()
  }).toBe(true)
  await page.locator('.prepare .primary').press('Enter')
  const practice = page.locator('.practice-view')
  const pose = async (name: string, duration: number) => {
    await page.evaluate(value => { document.documentElement.dataset.testPose = value }, name)
    await page.clock.runFor(duration)
  }
  await pose('centre', 1000)
  await expect(practice).toHaveAttribute('data-shift-stage', 'ready')
  await expect(practice.locator('.face-mesh')).toBeInViewport()
  const initial = await geometry(page)
  await practice.locator('.mesh-toggle').press('Enter')
  await expect(practice.locator('.face-mesh')).toHaveCount(0)
  expect(await geometry(page)).toEqual(initial)
  await practice.locator('.mesh-toggle').press('Enter')
  await pose('centre', 3200)
  await expect(practice).toHaveAttribute('data-shift-cue', 'sunHead')
  await expect(practice.locator('.motion-count strong')).toHaveText('0')
  await pose('turn', 700)
  await expect(practice).toHaveAttribute('data-shift-stage', 'seen')
  await expect(practice.locator('.motion-count strong')).toHaveText('1')
  await pose('turn', 8400)
  await expect(practice).toHaveAttribute('data-shift-cue', 'leafHead')
  await expect(practice.locator('.motion-count strong')).toHaveText('1')
  await pose('lost', 200)
  await expect(practice.locator('.face-mesh')).toHaveCount(0)
  await expect(practice).toHaveAttribute('data-shift-cue', 'restHead')
  expect(await geometry(page)).toEqual(initial)
  await pose('centre', 800)
  await expect(practice.locator('.face-mesh')).toHaveCount(0)
  await expect(practice.getByRole('status')).toHaveText('Camera · Paused')
  expect(await page.evaluate(() => (window as Window & { testVideo?: MediaStreamTrack }).testVideo?.enabled)).toBe(false)
  await expect(practice.locator('.motion-axis p')).toHaveText('Rest your head')
  await practice.locator('.help-button').press('Enter')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.shift-targets, .face-mesh, [role=timer]')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => (window as Window & { testVideo?: MediaStreamTrack }).testVideo?.readyState))
    .toBe('ended')
})
