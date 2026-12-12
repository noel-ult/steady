import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader'] },
  viewport: { width: 1366, height: 768 },
})

async function forbidCamera(page: Page) {
  await page.addInitScript(() => {
    // Inspect the detached HTML video without adding a test API to production.
    const play = HTMLVideoElement.prototype.play
    HTMLVideoElement.prototype.play = function () {
      if (!this.src.startsWith('blob:')) return play.call(this)
      const root = document.documentElement
      let previous = this.currentTime
      this.addEventListener('timeupdate', () => {
        if (previous > 14 && this.currentTime < 2) root.dataset.looped = 'yes'
        previous = this.currentTime
      })
      Object.assign(window, { clip: this })
      return play.call(this)
    }
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.cameraRequested = 'yes'
      throw new DOMException('Camera must not open for the demo', 'NotAllowedError')
    }
  })
}

async function openDrawerByKeyboard(page: Page) {
  // A cached document can finish loading before React renders the Home controls.
  await expect(page.locator('#toggle-family')).toBeVisible()
  await page.keyboard.press('Shift+D')
  await expect(page.locator('#family')).toBeVisible()
}

async function reopenOffline(page: Page, context: BrowserContext) {
  await page.goto('/')
  await page.locator('.sound').click()
  await openDrawerByKeyboard(page)
  await expect(page.getByText('Camera files saved')).toBeVisible({ timeout: 30_000 })
  await context.setOffline(true)
  const response = await page.reload()
  expect(response?.fromServiceWorker()).toBe(true)
  await openDrawerByKeyboard(page)
}

async function expectDrawnMesh(mesh: Locator) {
  await expect(mesh).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => mesh.evaluate(e => {
    const canvas = e as HTMLCanvasElement
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let points = 0
    for (let i = 1; i < data.length; i += 4) if (data[i] > 150) points++
    return points
  })).toBeGreaterThan(1000)
}

async function checkAccessibility(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(result.violations.map(v => v.id)).toEqual([])
}

test('Shift+D respects contact editing, closes with Escape and is disabled in standing and help', async ({ page }) => {
  await page.goto('/')
  await openDrawerByKeyboard(page)
  const panel = page.locator('#family')
  const toggle = page.locator('#toggle-family')
  await expect(toggle).toHaveAttribute('aria-keyshortcuts', 'Shift+D')
  const name = panel.getByLabel('Name', { exact: true })
  await name.focus()
  await page.keyboard.press('Shift+D')
  await expect(name).toHaveValue('D')
  await page.keyboard.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(panel).toHaveCount(0)
  await page.locator('.mode-card.standing').click()
  await page.keyboard.press('Shift+D')
  await expect(panel).toHaveCount(0)
  await page.locator('main .help-button').click()
  await page.keyboard.press('Shift+D')
  await expect(page.locator('#family, #toggle-family')).toHaveCount(0)
})

test('the phone demo opens on the moving face and mesh, with Help and a way back to the X', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await forbidCamera(page)
  await reopenOffline(page, context)
  await page.getByRole('switch', { name: 'Demo video' }).click()
  const face = page.locator('#family .coach-head')
  await expect(page.locator('#family-heading')).toBeFocused()
  await expect(face).toBeInViewport({ ratio: 0.99, timeout: 15_000 })
  await expect(page.locator('#family .face-mesh')).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('.mobile-help')).toBeInViewport({ ratio: 0.99 })
  await page.locator('.panel-heading button').click()
  const anchor = page.locator('.anchor-letter')
  const mesh = page.locator('main .face-mesh')
  await expect(anchor).toBeInViewport()
  await expectDrawnMesh(mesh)
  await expect(mesh).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('main .demo-label')).toHaveText('Demo video')
  await expect(page.locator('main .angles dd')).toHaveText([/^-?\d+\.\d°$/, /^-?\d+\.\d°$/])
  await expect(page.locator('main .help-button')).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('#toggle-family')).toBeFocused()
  await checkAccessibility(page)
  const position = await anchor.boundingBox()
  await page.getByRole('button', { name: 'Hide live view' }).click()
  await expect(page.locator('main .face-mesh, main .angles')).toHaveCount(0)
  expect(await anchor.boundingBox()).toEqual(position)
  await page.getByRole('button', { name: 'Show live view' }).click()
  await expect(mesh).toBeVisible()
  expect(await anchor.boundingBox()).toEqual(position)
  for (const [width, height] of [[844, 390], [667, 375]]) {
    await page.setViewportSize({ width, height })
    for (const label of ['Demo video', 'ഡെമോ വീഡിയോ']) {
      await expect(page.locator('main .demo-label')).toHaveText(label)
      for (const item of [anchor, mesh, page.locator('main .angles'), page.locator('main .help-button')]) {
        await expect(item).toBeInViewport({ ratio: 0.99 })
      }
      await page.locator('.language').press('Enter')
    }
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await page.locator('#toggle-family').click()
  await expect(face).toBeInViewport({ ratio: 0.99 })
  await expect(mesh).toHaveCount(0)
  await expect(page.locator('#family .face-mesh')).toBeInViewport({ ratio: 0.99 })
  await page.locator('.mobile-help').click()
  await expect(page.locator('.unwell-view')).toBeInViewport()
  await expect(page.locator('#family,.coach-head,.face-mesh')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested')
})

test('offline demo runs the real model, fades and restores leaves, loops without a camera or journal', async ({ page, context }) => {
  test.setTimeout(85_000)
  await forbidCamera(page)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await reopenOffline(page, context)
  const demo = page.getByRole('switch', { name: 'Demo video' })
  await demo.click()
  await expect(demo).toBeChecked()
  await expect(page.locator('main .demo-label')).toHaveText('Demo video')
  const mesh = page.locator('#family').getByRole('img', { name: 'Live face landmarks' })
  await expectDrawnMesh(mesh)
  await expect(page.locator('.angles dd').first()).toHaveText(/^-?\d+\.\d°$/)
  await expect(page.locator('.sway-chart polyline')).toHaveAttribute('points', /\d+,\d+/)
  const anchor = page.locator('.anchor-letter')
  const position = await anchor.boundingBox()
  const meter = page.getByRole('meter', { name: 'Leaf visibility' })
  const opacity = () => meter.getAttribute('aria-valuenow').then(Number)
  await expect.poll(opacity, { timeout: 15_000 }).toBeGreaterThan(20)
  // On a busy CPU the first quiet window can start after the first turn.
  // The clip turns at 6s and 22s (rest), then at 38s (focus). Require a real
  // movement reduction and recovery even if the first turn was missed.
  await expect(page.locator('.visibility-meter p')).toHaveText('Background reduced', { timeout: 36_000 })
  await expect.poll(opacity).toBeLessThan(10)
  await expect.poll(opacity, { timeout: 12_000 }).toBeGreaterThan(20)
  expect(await anchor.boundingBox()).toEqual(position)
  await expect(meter).toBeInViewport()
  await expect(page.locator('main .help-button')).toBeInViewport({ ratio: 0.99 })
  await checkAccessibility(page)

  // Observe the actual media wrap, independent of the app timer and decode latency.
  await expect(page.locator('html')).toHaveAttribute('data-looped', 'yes', { timeout: 20_000 })
  await expect(mesh).toBeVisible()
  await expect(page.locator('.speed-reading')).toHaveText(/^\d+\.\d °\/s$/)
  await page.keyboard.press('Shift+D')
  await expect(mesh).toHaveCount(0)
  await expect(page.locator('main .demo-label')).toBeVisible()
  await page.keyboard.press('Shift+D')
  await expect(mesh).toBeVisible()
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.locator('.leaves, .anchor-letter, .face-mesh')).toHaveCount(0)
  await expect(meter).toHaveAttribute('aria-valuenow', '0')
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(mesh).toBeVisible({ timeout: 12_000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.leaves, .leaf-control')).toHaveCount(0)
  await expect(meter).toHaveAttribute('aria-valuenow', '0')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(page.getByRole('button', { name: 'Show moving leaves' })).toBeVisible({ timeout: 12_000 })
  await demo.click()
  await expect(page.locator('.home-view')).toBeVisible()
  await expect(page.locator('.face-mesh, .leaves')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested')
  expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
  expect(errors).toEqual([])
})

test('an offline browser without WebM can run the bundled MP4 through the model', async ({ page, context }) => {
  await forbidCamera(page)
  await page.addInitScript(() => {
    const supported = HTMLVideoElement.prototype.canPlayType
    HTMLVideoElement.prototype.canPlayType = function (mime) {
      return mime.startsWith('video/webm') ? '' : supported.call(this, mime)
    }
  })
  await reopenOffline(page, context)
  const clip = page.waitForResponse('**/demo/attention.mp4')
  await page.getByRole('switch', { name: 'Demo video' }).click()
  expect((await clip).fromServiceWorker()).toBe(true)
  await expect(page.locator('.face-mesh')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.speed-reading')).toHaveText(/^\d+\.\d °\/s$/)
  await page.locator('main .help-button').click()
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.leaves, .face-mesh')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested')
  expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
})

test('a brief stall hides the demo layer and recovers only the previously enabled choice', async ({ page }) => {
  await forbidCamera(page)
  await page.goto('/')
  await page.locator('.sound').click()
  await page.locator('#toggle-family').click()
  await page.getByRole('switch', { name: 'Demo video' }).click()
  const meter = page.getByRole('meter')
  const mesh = page.locator('.face-mesh')
  const avatar = page.locator('.face-pair .coach-head')
  const opacity = () => meter.getAttribute('aria-valuenow').then(Number)
  await expect.poll(opacity, { timeout: 14_000 }).toBeGreaterThan(20)
  await expect(avatar).toBeVisible()
  await avatar.evaluate(node => node.setAttribute('data-original', 'yes'))
  async function interrupt() {
    await page.evaluate(() => (window as Window & { clip?: HTMLVideoElement }).clip!.pause())
    await expect(mesh).toHaveCount(0, { timeout: 1_500 })
    await expect(avatar).toBeHidden()
    await expect(page.locator('.leaves')).toHaveCount(0)
    await expect(meter).toHaveAttribute('aria-valuenow', '0')
    await page.evaluate(async () => {
      const clip = (window as Window & { clip?: HTMLVideoElement }).clip!
      clip.currentTime = 0
      await clip.play()
    })
    await expect(mesh).toBeVisible()
    await expect(avatar).toBeVisible()
    await expect(avatar).toHaveAttribute('data-original', 'yes')
    await expect(meter).toHaveAttribute('aria-valuenow', '0')
  }
  await interrupt()
  await expect(page.getByRole('button', { name: 'Hide leaves' })).toBeVisible({ timeout: 1_000 })
  await expect.poll(opacity, { timeout: 6_000 }).toBeGreaterThan(20)
  await page.getByRole('button', { name: 'Hide leaves' }).click()
  await interrupt()
  await expect(page.getByRole('button', { name: 'Show moving leaves' })).toBeVisible()
  await expect(page.locator('.leaves')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested')
})

test('if neither demo format plays, the timer and sample remain available without a camera', async ({ page }) => {
  await forbidCamera(page)
  await page.addInitScript(() => { HTMLVideoElement.prototype.canPlayType = () => '' })
  await page.goto('/')
  await page.locator('#toggle-family').click()
  await page.getByRole('switch', { name: 'Demo video' }).click()
  await expect(page.locator('main [role=status]')).toContainText('Demo video unavailable.')
  await expect(page.locator('aside')).toContainText('Demo video unavailable.')
  await expect(page.locator('.face-mesh, .leaves, .leaf-control')).toHaveCount(0)
  await page.locator('main').getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('button', { name: 'Replay sample' }).click()
  await expect(page.locator('.sample-label')).toHaveText('Simulated data')
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested')
})
