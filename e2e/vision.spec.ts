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
    await enableCamera(page)
    await expect(page.getByRole('status')).toHaveText('Camera · Live', { timeout: 15_000 })
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await family.click()
    const panel = page.getByRole('complementary')
    await expect(panel.getByText('Live', { exact: true })).toBeVisible()
    await expect(panel.locator('.speed-reading')).toHaveText(/^\d+\.\d °\/s$/)
    await expect(panel.getByText(/^\d+ fps$/)).toBeVisible()
    expect(await videoState(page)).toBe('live')
    await page.getByRole('main').getByRole('button', { name: /dizzy/ }).click()
    await expect(page.getByRole('heading', { name: 'Sit or lie down safely.' })).toBeVisible()
    await expect.poll(() => videoState(page)).toBe('ended')
    await expect(panel).toHaveCount(0)
    expect(external).toEqual([])
  })
})
