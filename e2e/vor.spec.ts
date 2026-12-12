import { expect, test, type Page } from '@playwright/test'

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
  await page.locator('.single-guide').press('Enter')
  await expect(page.locator('.coach-welcome .live-start')).toBeVisible()
}

async function watch(page: Page) {
  await page.locator('.live-start').press('Enter')
  await expect(page.locator('.coach-example h1')).toBeFocused()
  await expect(page.locator('.coach-example .coach-head')).toHaveAttribute('data-fixed-gaze', 'true')
}

async function prepare(page: Page) {
  await page.locator('.taught-exercise').press('Enter')
  await expect(page.locator('.coach-target .anchor-letter')).toBeVisible()
  await page.locator('.target-clear').press('Enter')
  await expect(page.locator('.prepare .action.primary')).toBeDisabled()
  await expect(page.locator('.prepare .switch-row')).not.toBeChecked()
  await page.locator('.movement-option').first().press('Enter')
}

for (const language of ['en', 'ml']) {
  test('the direct example stays watch-only, private and optional on a phone in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install()
    const camera = await observeCamera(page)
    await openWelcome(page, language)
    const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
    const before = await storage()
    await expect(page.locator('.coach-welcome h1')).toHaveAccessibleDescription(/VOR ×1/)
    await expect(page.locator('.coach-welcome .anchor-letter')).toBeInViewport({ ratio: .99 })
    await expect(page.locator('.coach-welcome .taught-exercise')).toBeInViewport({ ratio: .99 })
    await expect(page.locator('.live-start')).toHaveAccessibleName(language === 'ml' ? 'വ്യായാമം കാണിക്കൂ' : 'Show me the exercise')
    await expect(page.locator('.coach-welcome .switch-row')).not.toBeChecked()
    await watch(page)
    await expect(page.locator('.coach-example h1')).toHaveText(language === 'ml' ? 'നോക്കിയാൽ മതി' : 'Just watch')
    await expect(page.locator('.coach-example .help-button')).toBeInViewport({ ratio: 0.99 })
    // Let both orientations and the last voice cue finish without a response.
    await page.clock.fastForward(12_100)
    await page.clock.fastForward(12_100)
    await page.clock.fastForward(180_000)
    await expect(page.locator('.control-example')).toHaveText(language === 'ml' ? 'വീണ്ടും കാണൂ' : 'Watch again')
    await expect(page.locator('.movement-option, .practice-view, [role=timer]')).toHaveCount(0)
    await page.locator('.coach-example .action.primary').press('Enter')
    await expect(page.locator('.coach-finish')).toBeVisible()
    await page.locator('.finish-guide').press('Enter')
    await expect(page.locator('.home-view')).toBeVisible()
    expect(await camera()).toEqual({ requests: 0, states: [] })
    expect(await storage()).toBe(before)
  })

  test('blur ends timed practice and counts only confirmed clear rounds in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.clock.install()
    const camera = await observeCamera(page)
    await openWelcome(page, language)
    await watch(page)
    await prepare(page)
    await page.locator('.prepare .action.primary').press('Enter')
    const blur = page.locator('.practice-view .blur-rest')
    await expect(blur).toBeInViewport({ ratio: 0.99 })
    await expect(blur).toHaveAccessibleName(language === 'ml' ? 'അക്ഷരം മങ്ങി' : 'X is blurry')
    await page.clock.fastForward(20_100)
    await expect(blur).toHaveCount(0)
    await page.clock.fastForward(10_100)
    await expect(page.locator('.clarity-view')).toBeVisible()
    await page.clock.fastForward(90_000)
    await page.locator('.clarity-view .primary').press('Enter')
    await expect(blur).toBeVisible()
    await page.clock.fastForward(3_000)
    await blur.press('Enter')
    await expect(page.locator('.finish h1')).toHaveText(language === 'ml' ? 'ഇപ്പോൾ വിശ്രമിക്കൂ' : 'Rest now')
    await expect(page.locator('.practice-summary .clear-count')).toHaveText('1')
    await expect(page.locator('.motion-count, .anchor-letter, .face-mesh, [role=timer]')).toHaveCount(0)
    await page.clock.fastForward(180_000)
    await expect(page.locator('.finish .help-button')).toBeVisible()
    await page.locator('.finish .action.primary').press('Enter')
    expect(await camera()).toEqual({ requests: 0, states: [] })
    const log = await page.evaluate(() => localStorage.getItem('steady:journal:v1'))
    expect(log).toBeTruthy()
    expect(log).not.toMatch(/blur|clarity|clear|comfortable|answer|symptom|axis|movement|yaw|pitch|mesh|landmark/i)
    // The next practice must start with a fresh count.
    await page.locator('.mode-card.practice').press('Enter')
    await page.locator('.single-guide').press('Enter')
    await watch(page)
    await prepare(page)
    await page.locator('.prepare .action.primary').press('Enter')
    await blur.press('Enter')
    await expect(page.locator('.finish .clear-count')).toHaveText('0')
    await page.locator('main .help-button').press('Enter')
    await expect(page.locator('.unwell-view')).toBeVisible()
    await expect(page.locator('.practice-summary, .practice-view')).toHaveCount(0)
  })
}

test('back returns to the direct entry without restarting the example or retaining consent', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const camera = await observeCamera(page)
  await openWelcome(page)
  await expect(page.locator('.coach-welcome .switch-row')).toHaveCount(0)
  await watch(page)
  await expect(page.locator('.coach-example canvas')).toHaveCount(0)
  await prepare(page)
  const back = page.getByRole('button', { name: 'Back', exact: true })
  await back.press('Enter')
  await expect(page.locator('.coach-target h1')).toBeFocused()
  await back.press('Enter')
  await expect(page.locator('.control-example')).toHaveText('Watch again')
  await back.press('Enter')
  await expect(page.locator('.coach-welcome h1')).toBeFocused()
  await watch(page)
  await prepare(page)
  expect(await camera()).toEqual({ requests: 0, states: [] })
})

test('declining the camera still permits watching and stopping at the initial clarity question', async ({ page }) => {
  const camera = await observeCamera(page, 'denied')
  await openWelcome(page)
  await page.locator('.coach-welcome .switch-row').press('Enter')
  await expect(page.locator('.coach-welcome')).toContainText('Camera permission declined')
  await expect(page.locator('.coach-welcome .anchor-letter')).toBeInViewport()
  await expect(page.locator('.live-portrait')).toHaveCount(0)
  await watch(page)
  await page.locator('.taught-exercise').press('Enter')
  await page.getByRole('button', { name: 'Stop and rest' }).press('Enter')
  await expect(page.locator('.coach-finish')).toBeVisible()
  await expect(page.locator('.movement-option, .practice-summary, [role=timer]')).toHaveCount(0)
  expect(await camera()).toEqual({ requests: 1, states: [] })
  expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
})

for (const exit of ['watch', 'help']) {
  test(exit + ' releases a late camera grant from the introductory screen', async ({ page }) => {
    const camera = await observeCamera(page, 'pending')
    await openWelcome(page)
    await page.locator('.coach-welcome .switch-row').press('Enter')
    await expect.poll(camera).toEqual({ requests: 1, states: [] })
    if (exit === 'watch') await watch(page)
    else await page.locator('main .help-button').press('Enter')
    await page.evaluate(() => window.dispatchEvent(new Event('allow-camera')))
    await expect.poll(camera).toEqual({ requests: 1, states: ['ended'] })
    await expect(page.locator(exit === 'watch' ? '.coach-example' : '.unwell-view')).toBeVisible()
    await expect(page.locator('.face-mesh, .live-angles, .movement-option, [role=timer]')).toHaveCount(0)
  })
}

test('watching releases the live mirror, and reporting blur immediately releases a new camera', async ({ page }) => {
  test.skip(!fixture, 'Requires the virtual face fixture')
  await page.setViewportSize({ width: 390, height: 844 })
  const camera = await observeCamera(page)
  await openWelcome(page)
  await page.locator('.coach-welcome .switch-row').press('Enter')
  await expect(page.locator('.coach-welcome .face-mesh')).toBeVisible({ timeout: 15_000 })
  const angles = page.locator('.coach-welcome .live-angles')
  await expect(angles.locator('dt')).toHaveText(['Yaw', 'Pitch'])
  const degrees = /^-?\d+\.\d°$/
  await expect(angles.locator('dd')).toHaveText([degrees, degrees])
  await expect(page.locator('.coach-welcome .live-fps')).toHaveText(/^[1-9]\d* fps$/)
  expect(await camera()).toEqual({ requests: 1, states: ['live'] })
  await watch(page)
  await expect.poll(camera).toEqual({ requests: 1, states: ['ended'] })
  await expect(page.locator('.face-mesh, .live-angles')).toHaveCount(0)
  await prepare(page)
  expect(await camera()).toEqual({ requests: 1, states: ['ended'] })
  await page.locator('.prepare .switch-row').press('Enter')
  await expect(page.locator('.prepare .mirror-portrait')).toBeVisible({ timeout: 15_000 })
  await page.locator('.prepare .action.primary').press('Enter')
  await expect(page.locator('.practice-view .face-mesh')).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('.practice-mesh .angles dd')).toHaveText([degrees, degrees])
  await expect(page.locator('.anchor-letter')).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('#family, .demo-label')).toHaveCount(0)
  expect(await camera()).toEqual({ requests: 2, states: ['ended', 'live'] })
  await page.locator('.blur-rest').click()
  await expect.poll(camera).toEqual({ requests: 2, states: ['ended', 'ended'] })
  await expect(page.locator('.finish .clear-count')).toHaveText('0')
  await expect(page.locator('.anchor-letter, .face-mesh, .live-angles, [role=timer]')).toHaveCount(0)
  await page.locator('.finish .help-button').press('Enter')
  await expect(page.locator('.unwell-view')).toBeVisible()
})
