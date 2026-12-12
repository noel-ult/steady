import { expect, test, type Page } from '@playwright/test'
import { cameraReadings } from './cameraReadings'

const fixture = process.env.STEADY_CAMERA
test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader', '--mute-audio',
      ...(fixture ? ['--use-file-for-fake-video-capture=' + fixture] : [])],
  },
})

type MediaProbe = { requests: number, tracks: MediaStreamTrack[] }

// Record every stream, including one that arrives after the user has left.
async function observeCamera(page: Page, mode: 'live' | 'denied' | 'pending' = 'live') {
  await page.addInitScript(mode => {
    const probe: MediaProbe = { requests: 0, tracks: [] }
    Object.assign(window, { probe })
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async options => {
      probe.requests++
      if (mode === 'denied') throw new DOMException('Denied', 'NotAllowedError')
      if (mode === 'pending') await new Promise<void>(resolve =>
        window.addEventListener('allow-camera', () => resolve(), { once: true }))
      const stream = await open(options)
      probe.tracks.push(...stream.getVideoTracks())
      return stream
    }
  }, mode)
  return () => page.evaluate(() => {
    const { requests, tracks } = (window as Window & { probe?: MediaProbe }).probe!
    return { requests, states: tracks.map(track => track.readyState) }
  })
}

async function openWelcome(page: Page, language = 'en') {
  await page.goto('/')
  if (language === 'ml') await page.locator('.language').click()
  await page.locator('.mode-card.practice').press('Enter')
  await expect(page.locator('.coach-welcome .live-start')).toBeVisible()
}

async function start(page: Page) {
  await page.locator('.live-start').press('Enter')
  await expect(page.locator('.guide-look h1')).toBeFocused()
}

for (const language of ['en', 'ml']) {
  test('mobile ' + language + ' distinguishes matches, skips and comfort without camera access', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install()
    const camera = await observeCamera(page)
    await openWelcome(page, language)
    const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
    const before = await storage()
    await start(page)
    await expect(page.locator('.guide-look h1')).toContainText(language === 'ml' ? 'ചിത്രം ശ്രദ്ധിക്കൂ' : 'Notice the picture')
    const seen = new Set<string>()
    for (const answer of ['match', 'different', 'skip']) {
      const picture = page.locator('.guide-look .guide-picture')
      await expect(picture).toBeVisible()
      const label = await picture.getByRole('img').getAttribute('aria-label') ?? ''
      expect(label).toBeTruthy()
      seen.add(label)
      await page.locator('.guide-next').press('Enter')
      // No amount of waiting should answer a question on the person's behalf.
      await page.clock.fastForward(180_000)
      await expect(page.locator('.guide-recall h1')).toBeFocused()
      await expect(page.locator('.guide-recall h1')).toHaveText(language === 'ml' ? 'ഏത് ചിത്രമാണ് കണ്ടത്?' : 'Which picture did you see?')
      const choices = page.locator('.picture-choice')
      await expect(choices).toHaveCount(2)
      const offered = await choices.allTextContents()
      expect(new Set(offered).size).toBe(2)
      expect(offered).toContain(label)
      if (answer === 'skip') await page.locator('.skip-picture').press('Enter')
      else {
        const correct = offered.indexOf(label)
        await choices.nth(answer === 'match' ? correct : 1 - correct).press('Enter')
      }
      await page.clock.fastForward(180_000)
      await expect(page.locator('.guide-comfort h1')).toBeFocused()
      await expect(page.locator('.answer-review')).toContainText(label)
      await page.locator('.guide-continue').press('Enter')
    }
    expect(seen.size).toBe(3)
    const result = page.locator('.guide-result')
    await expect(result.locator('[data-metric="matches"]')).toHaveText('1 / 2')
    await expect(result.locator('[data-metric="comfortable"]')).toHaveText('3 / 3')
    await expect(page.locator('.face-mesh, .live-angles')).toHaveCount(0)
    await page.locator('.guide-done').press('Enter')
    await expect(page.locator('.home-view')).toBeVisible()
    expect(await camera()).toEqual({ requests: 0, states: [] })
    expect(await storage()).toBe(before)
  })

  test('live picture and Help stay in place through camera loss in ' + language, async ({ page }) => {
    await page.clock.install()
    await cameraReadings(page, 'position')
    await openWelcome(page, language)
    await start(page)
    await page.evaluate(() => document.fonts.ready)
    const toggle = page.locator('.guide-look .switch-row')
    const mesh = page.locator('.guide-look .face-mesh')
    const angles = page.locator('.guide-look .live-angles dd')
    const help = page.locator('main .help-button')
    const frame = async (pose: string, ms = 350) => {
      await page.evaluate(value => { document.documentElement.dataset.testPose = value }, pose)
      await page.clock.runFor(ms)
    }
    const bounds = () => page.locator('main .guide-picture, main .switch-row, main .action-stack button')
      .evaluateAll(nodes => nodes.map(node => {
        const r = node.getBoundingClientRect()
        return [r.x, r.y + scrollY, r.width, r.height].map(Math.round)
      }))
    for (const [width, height] of [[320, 568], [390, 844], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      await frame('tilted')
      await toggle.press('Enter')
      await expect(mesh).toBeInViewport({ ratio: 0.99 })
      await expect(angles).toHaveText(['-0.4°', '1.1°'])
      await expect(help).toBeInViewport({ ratio: 0.99 })
      const live = await bounds()
      await frame('lost')
      await expect(mesh).toHaveCount(0)
      await expect(angles).toHaveCount(0)
      await expect(toggle).toBeChecked()
      expect(await bounds(), 'lost at ' + width).toEqual(live)
      await frame('centre', 550)
      await expect(mesh).toBeVisible()
      await expect(angles).toHaveText(['0.0°', '0.0°'])
      expect(await bounds(), 'recovered at ' + width).toEqual(live)
      await frame('turn')
      await expect(angles).toHaveText(['12.0°', '0.0°'])
      expect.soft(await bounds(), 'head moved at ' + width).toEqual(live)
      await frame('centre', 450)
      await expect(page.locator('.live-portrait figcaption')).toContainText(
        language === 'ml' ? 'ആദ്യ സ്ഥാനത്തിനടുത്ത്' : 'Back near the start')
      expect.soft(await bounds(), 'head returned at ' + width).toEqual(live)
      await frame('silent')
      await expect(mesh).toHaveCount(0)
      await expect(toggle).toBeChecked()
      await page.clock.fastForward(2100)
      await expect(toggle).not.toBeChecked()
      await expect(mesh).toHaveCount(0)
      await expect(angles).toHaveCount(0)
      await expect(help).toBeInViewport({ ratio: 0.99 })
      expect(await bounds(), 'fallback at ' + width).toEqual(live)
    }
    await page.locator('.guide-stop').press('Enter')
    await expect(page.locator('[data-metric="returns"]')).toHaveText('3')
    await help.press('Enter')
    await expect(page.locator('.unwell-view')).toBeVisible()
  })
}

test('reduced motion keeps the guide still and idle time only pauses the picture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  const camera = await observeCamera(page)
  await openWelcome(page)
  await start(page)
  const picture = page.locator('.guide-picture')
  const first = await picture.getAttribute('data-picture')
  await expect(page.locator('.switch-row, .face-mesh, .live-angles')).toHaveCount(0)
  await page.clock.fastForward(180_000)
  await expect(page.locator('.guide-pause')).toContainText('Resume')
  await page.locator('.guide-pause').press('Enter')
  await expect(picture).toHaveAttribute('data-picture', first!)
  await page.locator('.guide-stop').press('Enter')
  await expect(page.locator('.guide-result')).toBeVisible()
  expect((await camera()).requests).toBe(0)
})

test('declining the camera keeps recall available and stopping records no comfort answer', async ({ page }) => {
  const camera = await observeCamera(page, 'denied')
  await openWelcome(page)
  await start(page)
  const toggle = page.locator('.guide-look .switch-row')
  await toggle.press('Enter')
  await expect(page.locator('.guide-look')).toContainText('Camera permission declined')
  await expect(toggle).not.toBeChecked()
  await page.locator('.guide-next').press('Enter')
  await page.locator('.skip-picture').press('Enter')
  await page.locator('.guide-comfort .guide-stop').press('Enter')
  await expect(page.locator('.guide-result')).toBeVisible()
  await expect(page.locator('[data-metric="matches"]')).toHaveText('No answers')
  await expect(page.locator('[data-metric="comfortable"]')).toHaveText('0 / 3')
  await expect(page.locator('.guide-result')).toContainText('No camera readings')
  expect(await camera()).toEqual({ requests: 1, states: [] })
})

test('pausing and stopping keep a late camera grant out of the next session', async ({ page }) => {
  const camera = await observeCamera(page, 'pending')
  await openWelcome(page)
  await start(page)
  const toggle = page.locator('.guide-look .switch-row')
  await toggle.press('Enter')
  await expect.poll(camera).toEqual({ requests: 1, states: [] })
  const pause = page.locator('.guide-pause')
  await pause.press('Enter')
  await expect(pause).toContainText('Resume')
  await pause.press('Enter')
  await expect(toggle).not.toBeChecked()
  await page.locator('.guide-next').press('Enter')
  await page.locator('.picture-choice').first().press('Enter')
  await page.locator('.guide-continue').press('Enter')
  await page.locator('.guide-stop').press('Enter')
  await expect(page.locator('[data-metric="comfortable"]')).toHaveText('1 / 3')
  await page.locator('.guide-done').press('Enter')
  await page.locator('.mode-card.practice').press('Enter')
  await start(page)
  await page.evaluate(() => window.dispatchEvent(new Event('allow-camera')))
  await expect.poll(camera).toEqual({ requests: 1, states: ['ended'] })
  await expect(toggle).not.toBeChecked()
  await page.locator('.guide-stop').press('Enter')
  await expect(page.locator('[data-metric="comfortable"]')).toHaveText('0 / 3')
  await expect(page.locator('[data-metric="matches"]')).toHaveText('No answers')
  await expect(page.locator('.guide-result')).toContainText('No camera readings')
})

test('Help cancels an outstanding permission request and releases a late grant', async ({ page }) => {
  const camera = await observeCamera(page, 'pending')
  await openWelcome(page)
  await start(page)
  await page.locator('.guide-look .switch-row').press('Enter')
  await expect.poll(camera).toEqual({ requests: 1, states: [] })
  await page.locator('main .help-button').press('Enter')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('allow-camera')))
  await expect.poll(camera).toEqual({ requests: 1, states: ['ended'] })
  await expect(page.locator('.face-mesh, .live-angles, .guide-picture, .guide-result')).toHaveCount(0)
})

test('a disconnected camera clears the live readings while the picture stays available', async ({ page }) => {
  test.skip(!fixture, 'Requires the virtual face fixture')
  const camera = await observeCamera(page)
  await openWelcome(page)
  await start(page)
  const picture = page.locator('.guide-picture')
  const first = await picture.getAttribute('data-picture')
  const toggle = page.locator('.guide-look .switch-row')
  await toggle.press('Enter')
  await expect(page.locator('.guide-look .face-mesh')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.live-angles')).toBeVisible()
  await page.evaluate(() => {
    const { tracks } = (window as Window & { probe?: MediaProbe }).probe!
    tracks[0].dispatchEvent(new Event('ended'))
  })
  await expect.poll(camera).toEqual({ requests: 1, states: ['ended'] })
  await expect(page.locator('.face-mesh, .live-angles')).toHaveCount(0)
  await expect(toggle).not.toBeChecked()
  await expect(picture).toHaveAttribute('data-picture', first!)
  await page.locator('.guide-next').press('Enter')
  await page.locator('.skip-picture').press('Enter')
  await page.locator('.guide-continue').press('Enter')
  await expect(toggle).not.toBeChecked()
  expect((await camera()).requests).toBe(1)
})

test('the live guide mirrors one camera and releases it for questions, hiding and Help', async ({ page }) => {
  test.skip(!fixture, 'Requires the virtual face fixture')
  await page.setViewportSize({ width: 390, height: 844 })
  const camera = await observeCamera(page)
  await openWelcome(page)
  await page.locator('.coach-welcome .switch-row').press('Enter')
  await expect(page.locator('.coach-welcome .face-mesh')).toBeVisible({ timeout: 15_000 })
  await start(page)
  const mesh = page.locator('.guide-look .live-portrait .face-mesh')
  await expect(mesh).toBeInViewport({ ratio: 0.99 })
  const angles = page.locator('.guide-look .live-angles')
  await expect(angles.locator('dt')).toHaveText(['Yaw', 'Pitch'])
  const degrees = /^-?\d+\.\d°$/
  await expect(angles.locator('dd')).toHaveText([degrees, degrees])
  await expect(page.locator('.guide-look .live-fps')).toHaveText(/^[1-9]\d* fps$/)
  await expect(page.locator('.guide-look .coach-head')).toBeVisible()
  await expect(page.locator('#family')).toHaveCount(0)
  expect(await camera()).toEqual({ requests: 1, states: ['live'] })
  await page.locator('.guide-next').press('Enter')
  await expect.poll(camera).toEqual({ requests: 1, states: ['ended'] })
  await page.locator('.skip-picture').press('Enter')
  await expect(page.locator('.guide-comfort')).toContainText('The camera will turn on for the next picture.')
  expect((await camera()).requests).toBe(1)
  await page.locator('.guide-continue').press('Enter')
  await expect(mesh).toBeVisible({ timeout: 15_000 })
  expect(await camera()).toEqual({ requests: 2, states: ['ended', 'live'] })
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(camera).toEqual({ requests: 2, states: ['ended', 'ended'] })
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.locator('.guide-pause')).toContainText('Resume')
  await page.locator('.guide-pause').press('Enter')
  const toggle = page.locator('.guide-look .switch-row')
  await expect(toggle).not.toBeChecked()
  await expect(mesh).toHaveCount(0)
  expect((await camera()).requests).toBe(2)
  await toggle.press('Enter')
  await expect.poll(camera).toEqual({ requests: 3, states: ['ended', 'ended', 'live'] })
  await page.locator('main .help-button').press('Enter')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect.poll(camera).toEqual({ requests: 3, states: ['ended', 'ended', 'ended'] })
  await expect(page.locator('.face-mesh, .live-angles')).toHaveCount(0)
})
