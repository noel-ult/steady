import { expect, test, type Page } from '@playwright/test'

// Browser launch options are worker-scoped. Never allow a test to open a real camera.
const fixture = process.env.STEADY_CAMERA
test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      ...(fixture ? ['--use-file-for-fake-video-capture=' + fixture, '--enable-unsafe-swiftshader'] : []),
    ],
  },
})

async function enableCamera(page: Page) {
  await page.getByRole('button', { name: /2-minute practice/ }).click()
  const camera = page.getByRole('switch', { name: 'Camera guidance' })
  await expect(camera).not.toBeChecked()
  await camera.click()
}

function videoState(page: Page) {
  return page.evaluate(() =>
    (window as Window & { testVideo?: MediaStreamTrack }).testVideo?.readyState)
}

test('declining camera access still allows timed practice', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Permission denied', 'NotAllowedError')
    }
  })
  await page.goto('/')
  await enableCamera(page)
  await expect(page.getByRole('status')).toContainText('Camera permission declined.')
  await expect(page.getByRole('switch', { name: 'Camera guidance' })).not.toBeChecked()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Look at the letter' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Timed practice only.')
  await expect(page.getByRole('timer')).toBeVisible()
})

test('a missing camera explains the switch and retries only on request', async ({ page }) => {
  await page.addInitScript(() => {
    let attempts = 0
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Camera', ++attempts === 1 ? 'NotFoundError' : 'NotAllowedError')
    }
  })
  await page.goto('/')
  await enableCamera(page)
  const camera = page.getByRole('switch', { name: 'Camera guidance' })
  await expect(camera).not.toBeChecked()
  await expect(camera).toHaveAccessibleDescription('No camera found. Check your camera switch. Timed practice only.')
  await camera.click()
  await expect(camera).toHaveAccessibleDescription('Camera permission declined. Timed practice only.')
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('timer')).toBeVisible()
})

test('starting without the camera releases a subsequently granted track', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.addEventListener('grant-camera', () => {
        const stream = document.createElement('canvas').captureStream()
        Object.assign(window, { testVideo: stream.getVideoTracks()[0] })
        resolve(stream)
      }, { once: true })
    })
  })
  await page.goto('/')
  await enableCamera(page)
  await page.getByRole('button', { name: 'Start without camera' }).click()
  await expect(page.getByRole('timer')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('grant-camera')))
  await expect.poll(() => videoState(page)).toBe('ended')
  await page.getByRole('button', { name: 'Family & technology' }).click()
  await expect(page.getByRole('complementary').getByText('Timer only')).toBeVisible()
})

test('a sustained speed signal triggers the spoken cue and early rest only after opt-in', async ({ page }) => {
  // Inject readings at the worker boundary. No one needs to perform fast head turns.
  await page.addInitScript(() => {
    class SpeedWorker {
      onmessage?: (event: MessageEvent) => void
      constructor() {
        queueMicrotask(() => this.onmessage?.(new MessageEvent('message', { data: { type: 'ready' } })))
      }
      postMessage({ bitmap, timestampMs }: { bitmap: ImageBitmap, timestampMs: number }) {
        bitmap.close()
        const sample = { timestampMs, yawDeg: 0, pitchDeg: 0, smoothedYawDeg: 0, smoothedPitchDeg: 0,
          swayDeg: 0, filteredSpeedDps: 60, yawSpeedDps: 60, totalSpeedDps: 60 }
        this.onmessage?.(new MessageEvent('message', { data: { type: 'result', tracked: true, sample } }))
      }
      terminate() { this.onmessage = undefined }
    }
    Object.assign(window, { Worker: SpeedWorker })
  })
  const cues: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.endsWith('.mp3')) cues.push(path)
  })
  await page.goto('/')
  await enableCamera(page)
  await expect(page.locator('#camera-help')).toHaveText('Camera · Live')
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await page.locator('#toggle-family').click()
  await expect(page.locator('.speed-reading')).toHaveText('60.0 °/s')
  await expect(page.locator('.readings dd')).toContainText(['Off', 'None', 'Focus'])
  await page.getByRole('switch', { name: 'Demo coaching' }).click()
  await expect(page.locator('main [role=status]')).toHaveText('Slower')
  await expect.poll(() => cues).toContain('/audio/en-IN/slower.mp3')
  await expect(page.locator('h1')).toHaveText('Relax and rest')
  await expect(page.locator('.readings dd')).toContainText(['Early rest', 'Rest'])
  await expect(page.locator('.anchor-letter')).toHaveCount(0)
  await page.getByRole('main').getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.locator('aside').getByText('Slower cues', { exact: true })).toBeVisible()
  await expect(page.locator('aside dl').last().locator('dd').nth(1)).toHaveText('1')
})

test.describe('MediaPipe with a fixture camera', () => {
  test.skip(!fixture, 'Generate a Y4M using scripts/camera-fixture.mjs and set STEADY_CAMERA')

  test('runs offline, reports live motion locally and releases the camera on help', async ({
    baseURL, context, page,
  }) => {
    const origin = new URL(baseURL!).origin
    const external: string[] = []
    context.on('request', request => {
      const url = new URL(request.url())
      if (url.protocol.startsWith('http') && url.origin !== origin) external.push(request.url())
    })
    await page.addInitScript(() => {
      const media = navigator.mediaDevices
      const open = media.getUserMedia.bind(media)
      media.getUserMedia = async constraints => {
        const stream = await open(constraints)
        Object.assign(window, { testVideo: stream.getVideoTracks()[0] })
        return stream
      }
    })
    await page.goto('/')
    const family = page.getByRole('button', { name: 'Family & technology' })
    await family.click()
    await expect(page.getByText('Camera files saved')).toBeVisible({ timeout: 15_000 })
    await context.setOffline(true)
    await page.reload()
    // At this height the letter's text hit area can extend beyond its line
    // box in Chromium. The button below must receive the actual pointer event.
    await page.setViewportSize({ width: 1366, height: 860 })
    await enableCamera(page)
    await expect(page.getByRole('status')).toHaveText('Camera · Live', { timeout: 15_000 })
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await family.click()
    const panel = page.getByRole('complementary')
    await expect(panel.getByText('Live', { exact: true })).toBeVisible()
    await expect(panel.locator('.speed-reading')).toHaveText(/^\d+\.\d °\/s$/)
    await expect(panel.getByText(/^\d+ fps$/)).toBeVisible()
    await expect(panel.locator('.face-mesh')).toBeVisible()
    const leaves = page.getByRole('button', { name: 'Show moving leaves' })
    await expect(leaves).toBeVisible()
    await expect(page.locator('.leaves')).toHaveCount(0)
    await leaves.click()
    await expect(page.getByRole('button', { name: 'Hide leaves' })).toBeVisible()
    await expect.poll(async () => Number(await panel.getByRole('meter').getAttribute('aria-valuenow')),
      { timeout: 10_000 }).toBeGreaterThan(30)
    await page.getByRole('button', { name: 'Hide leaves' }).click()
    await expect(page.locator('.leaves')).toHaveCount(0)
    await expect(panel.getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
    expect(await videoState(page)).toBe('live')
    await page.getByRole('main').getByRole('button', { name: /dizzy/ }).click()
    await expect(page.getByRole('heading', { name: 'Sit or lie down safely.' })).toBeVisible()
    await expect.poll(() => videoState(page)).toBe('ended')
    await expect(panel).toHaveCount(0)
    await expect(page.locator('.face-mesh, .anchor-letter')).toHaveCount(0)
    const journal = await page.evaluate(() => JSON.parse(localStorage.getItem('steady:journal:v1')!))
    expect(journal.days[0].sessions).toBe(1)
    expect(journal.days[0].trackedSeconds).toBeGreaterThan(1)
    expect(external).toEqual([])
  })

  test('the Malayalam target stays fixed with live tracking, leaf controls and the drawer', async ({ page }) => {
    await page.goto('/')
    await page.locator('.sound').click()
    await enableCamera(page)
    await expect(page.locator('#camera-help')).toHaveText('Camera · Live', { timeout: 15_000 })
    await page.locator('.language').click()
    await page.locator('main .action.primary').click()
    // Chromium can round a percentage layout by 1/64th of a CSS pixel.
    // Compare the rendered pixel bounds, just as for the timer-only path.
    const anchorPixels = () => page.locator('.anchor-letter').evaluate(e => {
      const { x, y, width, height } = e.getBoundingClientRect()
      return [x, y, width, height].map(n => Math.round(n * devicePixelRatio))
    })
    const control = page.locator('.leaf-control')
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [[320, 568], [390, 844], [1280, 720], [1366, 768]]) {
      await page.setViewportSize({ width, height })
      await expect(control).toBeVisible()
      const position = await anchorPixels()
      await control.click()
      expect(await anchorPixels()).toEqual(position)
      await page.locator('#toggle-family').click()
      expect(await anchorPixels()).toEqual(position)
      await expect(page.locator('main .help-button')).toBeInViewport({ ratio: 0.99 })
      await page.locator('#toggle-family').click()
      await control.click()
    }
    await page.locator('main .help-button').click()
    await expect(page.locator('.leaves, .face-mesh')).toHaveCount(0)
  })
})
