import { setTimeout as delay } from 'node:timers/promises'
import { expect, test } from '@playwright/test'

const fixture = process.env.STEADY_CAMERA
test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
      ...(fixture ? ['--use-file-for-fake-video-capture=' + fixture, '--enable-unsafe-swiftshader'] : []),
    ],
  },
})

function hold() {
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  return { release, wait }
}

test('first-use tracking shares slow downloads before the service worker takes control', async ({ page, context }) => {
  test.skip(!fixture, 'Requires STEADY_CAMERA with a synthetic Y4M source')
  const shell = hold()
  const camera = hold()
  const binaries: string[] = []
  // Hold the core install open at an unrelated prompt as on a slow connection.
  await context.route('**/audio/ml-IN/watchTurn.mp3', async route => {
    if (route.request().serviceWorker()) await shell.wait
    await route.continue()
  })
  await context.route(/\/vision\/v1\/.*\.(?:wasm|task)$/, async route => {
    binaries.push(route.request().url())
    if (route.request().url().endsWith('.wasm')) await camera.wait
    await route.continue()
  })
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async constraints => {
      const stream = await open(constraints)
      Object.assign(window, { testTrack: stream.getVideoTracks()[0] })
      return stream
    }
  })
  const track = () => page.evaluate(() =>
    (window as Window & { testTrack?: MediaStreamTrack }).testTrack?.readyState)
  try {
    await page.goto('/')
    await expect.poll(() => binaries.length).toBe(2)
    expect(await track()).toBeUndefined()
    await page.locator('.mode-card.practice').click()
    await page.locator('.single-guide').press('Enter')
    const toggle = page.locator('.coach-welcome .switch-row')
    await toggle.click()
    await expect.poll(track).toBe('live')
    // Use real time for this one regression. Advancing a synthetic page clock
    // would skew actual camera capture timestamps and trigger stale-frame loss.
    await delay(12_500)
    await expect(toggle).toBeChecked()
    camera.release()
    await expect(page.locator('.coach-welcome .mirror-portrait .face-mesh')).toBeVisible({ timeout: 15_000 })
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(false)
    await page.locator('main .help-button').click()
    await expect.poll(track).toBe('ended')
    shell.release()
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await expect.poll(() => page.evaluate(async () =>
      (await (await caches.open('steady-vision-v1')).keys()).length)).toBe(3)
    expect(new Set(binaries).size).toBe(2)
    expect(binaries).toHaveLength(2)
  } finally {
    camera.release()
    shell.release()
  }
})
