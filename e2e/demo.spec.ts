import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader'] },
  viewport: { width: 1366, height: 768 },
})

async function forbidCamera(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.cameraRequested = 'yes'
      throw new DOMException('Camera must not open for the demo', 'NotAllowedError')
    }
  })
}

test('Shift+D respects contact editing, closes with Escape and is disabled in standing and help', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Shift+D')
  const panel = page.locator('#family')
  const toggle = page.locator('#toggle-family')
  await expect(toggle).toHaveAttribute('aria-keyshortcuts', 'Shift+D')
  await expect(panel).toBeVisible()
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

test('offline demo runs the real model, fades and restores leaves, loops without a camera or journal', async ({ page, context }) => {
  test.setTimeout(85_000)
  await forbidCamera(page)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.locator('.sound').click()
  await page.keyboard.press('Shift+D')
  await expect(page.getByText('Camera files saved')).toBeVisible({ timeout: 30_000 })
  await context.setOffline(true)
  await page.reload()
  await page.keyboard.press('Shift+D')
  const demo = page.getByRole('switch', { name: 'Demo video' })
  await demo.click()
  await expect(demo).toBeChecked()
  await expect(page.locator('main .demo-label')).toHaveText('Demo video')
  const mesh = page.getByRole('img', { name: 'Live face landmarks' })
  await expect(mesh).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => mesh.evaluate(e => {
    const canvas = e as HTMLCanvasElement
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let points = 0
    for (let i = 1; i < data.length; i += 4) if (data[i] > 150) points++
    return points
  })).toBeGreaterThan(1000)
  await expect(page.locator('.angles dd').first()).toHaveText(/^-?\d+\.\d°$/)
  await expect(page.locator('.sway-chart polyline')).toHaveAttribute('points', /\d+,\d+/)
  const anchor = page.locator('.anchor-letter')
  const position = await anchor.boundingBox()
  const meter = page.getByRole('meter', { name: 'Leaf visibility' })
  const opacity = () => meter.getAttribute('aria-valuenow').then(Number)
  await expect.poll(opacity, { timeout: 15_000 }).toBeGreaterThan(20)
  await expect(page.locator('.visibility-meter p')).toHaveText('Background reduced', { timeout: 12_000 })
  await expect.poll(opacity).toBeLessThan(10)
  await expect.poll(opacity, { timeout: 12_000 }).toBeGreaterThan(20)
  expect(await anchor.boundingBox()).toEqual(position)
  await expect(meter).toBeInViewport()
  await expect(page.locator('main .help-button')).toBeInViewport({ ratio: 0.99 })
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(result.violations.map(v => v.id)).toEqual([])

  // 02:00 → 01:43 spans the 16 s local clip boundary. The detector must still be updating.
  await expect(page.getByRole('timer')).toHaveText(/01:4[0-2]/, { timeout: 12_000 })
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
  await expect(page.getByRole('button', { name: 'Show moving leaves' })).toBeVisible()
  await demo.click()
  await expect(page.locator('.home-view')).toBeVisible()
  await expect(page.locator('.face-mesh, .leaves')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested')
  expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
  expect(errors).toEqual([])
})

test('if neither demo format plays, the timer and sample remain available without a camera', async ({ page }) => {
  await forbidCamera(page)
  await page.addInitScript(() => { HTMLVideoElement.prototype.canPlayType = () => '' })
  await page.goto('/')
  await page.locator('#toggle-family').click()
  await page.getByRole('switch', { name: 'Demo video' }).click()
  await expect(page.locator('main [role=status]')).toHaveText('Timed practice only.')
  await expect(page.locator('aside')).toContainText('Demo video unavailable.')
  await expect(page.locator('.face-mesh, .leaves, .leaf-control')).toHaveCount(0)
  await page.locator('main').getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('button', { name: 'Replay sample' }).click()
  await expect(page.locator('.sample-label')).toHaveText('Simulated data')
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested')
})
