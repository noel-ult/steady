import { expect, test, type Page } from '@playwright/test'

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader', '--mute-audio'] },
})

type CameraWindow = Window & {
  poseCamera?: { tile: number, tracks: MediaStreamTrack[] }
  nextFrameTime?: () => Promise<void>
}

// Only replace the video input. The production worker, landmarks, filtering
// and turn detection all run on frames from the bundled synthetic portrait.
async function poseCamera(page: Page) {
  // Simulate a 10 fps source. Advance both clocks only when Chromium has
  // actually delivered a frame, so a busy CI machine cannot create spurious
  // gaps in this motion sequence. No app timeout or worker result is mocked.
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(5000)
  await page.exposeFunction('nextFrameTime', () => page.clock.fastForward(100))
  await page.addInitScript(() => {
    const camera = { tile: 0, tracks: [] as MediaStreamTrack[] }
    Object.assign(window, { poseCamera: camera })
    let paint: () => void
    const schedule = HTMLVideoElement.prototype.requestVideoFrameCallback
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (callback) {
      const id = schedule.call(this, async (_, frame) => {
        await (window as CameraWindow).nextFrameTime!()
        const now = performance.now()
        callback(now, { ...frame, captureTime: now })
      })
      paint()
      return id
    }
    navigator.mediaDevices.getUserMedia = async () => {
      const sheet = new Image()
      sheet.src = '/coach/poses.webp'
      await sheet.decode()
      const canvas = document.createElement('canvas')
      const width = canvas.width = sheet.naturalWidth / 5
      const height = canvas.height = sheet.naturalHeight / 5
      const context = canvas.getContext('2d')!
      const stream = canvas.captureStream()
      const track = stream.getVideoTracks()[0]
      camera.tracks.push(track)
      paint = () => {
        const { tile } = camera
        context.drawImage(sheet, tile % 5 * width, Math.floor(tile / 5) * height, width, height, 0, 0, width, height)
      }
      paint()
      return stream
    }
  })
  return {
    show: (tile: number) => page.evaluate(i => { (window as CameraWindow).poseCamera!.tile = i }, tile),
    states: () => page.evaluate(() => (window as CameraWindow).poseCamera!.tracks.map(track =>
      track.readyState === 'ended' || track.enabled ? track.readyState : 'standby')),
  }
}

test('MediaPipe sees two settled shifts and the report uses the measured angles', async ({ page }) => {
  test.setTimeout(55_000)
  await page.setViewportSize({ width: 768, height: 1024 })
  const camera = await poseCamera(page)
  await page.goto('/')
  for (const selector of ['.mode-card.practice', '.single-guide', '.exercise-choice button:last-child', '.taught-exercise',
    '.target-clear', '.prepare .switch-row']) await page.locator(selector).press('Enter')
  await expect(page.locator('.prepare .mirror-portrait')).toBeVisible({ timeout: 15_000 })
  await page.locator('.prepare .primary').press('Enter')
  const practice = page.locator('.practice-view')
  await expect(practice.locator('.face-mesh')).toBeInViewport()
  const pictureBounds = () => practice.locator('.picture,.practice-mesh').evaluateAll(items =>
    items.map(el => {
      const { left, right } = el.getBoundingClientRect()
      return [left, right]
    }))
  const initial = await pictureBounds()
  const [sun, leaf, mesh] = initial
  expect(sun[1]).toBeLessThan(mesh[0])
  expect(leaf[0]).toBeGreaterThan(mesh[1])
  for (const [index, cue, tile] of [[1, 'sunHead', 3], [2, 'leafHead', 15]] as const) {
    await expect(practice).toHaveAttribute('data-shift-cue', cue, { timeout: 18_000 })
    await camera.show(tile)
    await expect(practice).toHaveAttribute('data-shift-stage', 'seen', { timeout: 8000 })
    await expect(practice.locator('.motion-count strong')).toHaveText(String(index))
    expect(await pictureBounds()).toEqual(initial)
  }
  await practice.locator('.blur-rest').press('Enter')
  await expect.poll(camera.states).toEqual(['ended'])
  await page.locator('.open-report').press('Enter')
  await expect(page.locator('.finding')).toHaveText('The widest movement was side to side.')
  await expect(page.locator('.axis-reading.roll dd').first()).toHaveText(/[0-9]+\.[0-9] °/)
  await expect(page.locator('.report-rounds')).toContainText('Head shifts seen2')
})

for (const axis of ['horizontal', 'vertical'] as const) {
  test('MediaPipe observes opposite ' + axis + ' movements around a fixed target', async ({ page }) => {
    const horizontal = axis === 'horizontal'
    test.setTimeout(55_000)
    await page.setViewportSize(horizontal ? { width: 1024, height: 768 } : { width: 390, height: 844 })
    const camera = await poseCamera(page)
    await page.goto('/')
    await page.locator('.mode-card.practice').press('Enter')
    await page.locator('.single-guide').press('Enter')
    await page.locator('.coach-welcome .taught-exercise').press('Enter')
    await page.locator('.coach-target .target-clear').press('Enter')
    await page.locator('.prepare .movement-option').nth(horizontal ? 0 : 1).press('Enter')
    expect(await camera.states()).toEqual([])
    await page.locator('.prepare .switch-row').press('Enter')
    await expect(page.locator('.prepare .mirror-portrait')).toBeVisible({ timeout: 15_000 })
    await page.evaluate(() => document.fonts.ready)
    await page.locator('.prepare .action.primary').press('Enter')

    const practice = page.locator('.practice-view')
    const target = practice.locator('.anchor-letter')
    const returns = practice.locator('.motion-count strong')
    await expect(practice).toHaveAttribute('data-turn-stage', 'ready')
    await expect(practice.locator('.face-mesh')).toBeInViewport()
    await expect(target).toBeInViewport()
    const initial = await target.boundingBox()
    await expect(returns).toHaveText('0')

    // Hold the pose until the camera observes it, independent of frame rate.
    const tiles = horizontal ? [3, 15] : [22, 10]
    for (const [i, tile] of tiles.entries()) {
      await camera.show(tile)
      await expect(practice).toHaveAttribute('data-turn-stage', 'away')
      await expect(practice.locator('.motion-axis p')).toHaveText('Gently return to centre')
      await expect(returns).toHaveText(String(i))
      expect(await target.boundingBox()).toEqual(initial)
      await camera.show(0)
      await expect(practice).toHaveAttribute('data-turn-stage', 'alternate')
      await expect(returns).toHaveText(String(i + 1))
      expect(await target.boundingBox()).toEqual(initial)
    }
    if (horizontal) {
      // No video callbacks advance this test clock in standby.
      await expect(practice.locator('h1')).toHaveText('Relax and rest', { timeout: 33_000 })
      await expect.poll(camera.states).toEqual(['standby'])
      await page.clock.fastForward(10_500)
      await expect(page.locator('.clarity-view .pair-count strong')).toHaveText('1')
      await expect.poll(camera.states).toEqual(['standby'])
      await page.locator('.clarity-view .primary').press('Enter')
      await expect(practice).toHaveAttribute('data-turn-stage', 'ready', { timeout: 12_000 })
      await expect(practice.locator('.face-mesh')).toBeInViewport()
      await expect(returns).toHaveText('0')
      expect(await camera.states()).toEqual(['live'])
      await practice.getByRole('button', { name: 'Stop', exact: true }).press('Enter')
      await expect.poll(camera.states).toEqual(['ended'])
    } else {
      await practice.getByRole('button', { name: 'Pause', exact: true }).press('Enter')
      await expect.poll(camera.states).toEqual(['ended'])
      await practice.getByRole('button', { name: 'Resume', exact: true }).press('Enter')
      await expect(practice).toHaveAttribute('data-turn-stage', 'ready', { timeout: 10_000 })
      await expect(returns).toHaveText('2')
      expect(await camera.states()).toEqual(['ended', 'live'])
      await practice.locator('.help-button').press('Enter')
      await expect(page.locator('.unwell-view')).toBeVisible()
      await expect.poll(camera.states).toEqual(['ended', 'ended'])
    }
  })
}
