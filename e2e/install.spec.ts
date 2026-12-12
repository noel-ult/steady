import { setTimeout as delay } from 'node:timers/promises'
import { expect, test } from '@playwright/test'

test('offline installation overlaps up to six audio downloads and caches each file once', async ({ page, context }) => {
  const prompts: string[] = []
  let active = 0, peak = 0
  await context.route('**/audio/**/*.mp3', async route => {
    const request = route.request()
    if (request.serviceWorker()) {
      prompts.push(new URL(request.url()).pathname)
      peak = Math.max(peak, ++active)
      // Hold the response long enough for simultaneous requests to arrive.
      await delay(50)
      active--
    }
    await route.continue()
  })
  await page.goto('/')
  await page.locator('#toggle-family').click()
  await expect(page.getByText('Activities and audio saved')).toBeVisible({ timeout: 20_000 })
  expect(peak).toBeGreaterThan(1)
  expect(peak).toBeLessThanOrEqual(6)
  expect(new Set(prompts).size).toBe(prompts.length)
  // Activation must preserve the entries from every installer. A single
  // installer cleaning the shared cache would erase all the other groups.
  const cached = await page.evaluate(async () => {
    const files: string[] = []
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) {
        const path = new URL(request.url).pathname
        if (path.endsWith('.mp3')) files.push(path)
      }
    }
    return files
  })
  expect(cached.sort()).toEqual(prompts.sort())
})

test('one unavailable recording blocks activation and a fresh visit can finish installation', async ({ page, context }) => {
  const url = '**/audio/ml-IN/watchTurn.mp3'
  await context.route(url, async route => {
    if (!route.request().serviceWorker()) return route.continue()
    await route.fulfill({ status: 503, body: 'Unavailable' })
  })
  await page.goto('/')
  await page.locator('#toggle-family').click()
  await expect(page.getByText('Offline access unavailable')).toBeVisible({ timeout: 15_000 })
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(false)
  await context.unroute(url)
  await page.reload()
  await page.locator('#toggle-family').click()
  await expect(page.getByText('Activities and audio saved')).toBeVisible({ timeout: 15_000 })
  await context.setOffline(true)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  const restored = await page.evaluate(async () => {
    const response = await fetch('audio/ml-IN/watchTurn.mp3')
    return response.ok && (await response.arrayBuffer()).byteLength > 0
  })
  expect(restored).toBe(true)
})
