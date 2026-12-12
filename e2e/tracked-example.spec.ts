import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { beginCapture, installVoiceStub } from './mockVoice'

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--mute-audio', '--enable-unsafe-swiftshader'] } })

const journal = (page: Page) => page.evaluate(() => localStorage.getItem('steady:journal:v1'))

test.beforeEach(async ({ page }) => {
  await installVoiceStub(page)
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.mediaRequested = 'yes'
      throw new DOMException('Unexpected media capture', 'NotAllowedError')
    }
  })
})

test.afterEach(async ({ page }) => {
  await expect(page.locator('html')).not.toHaveAttribute('data-media-requested')
  await expect(page.locator('html')).not.toHaveAttribute('data-recognizer', /-IN$/)
})

test('offline model tracking measures both shifts and exports only simulated observations', async ({ page, context }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.locator('.sound').press('Enter')
  await page.locator('#toggle-family').press('Enter')
  await expect(page.getByText('Camera files saved')).toBeVisible({ timeout: 30_000 })
  await context.setOffline(true)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  await page.locator('#toggle-family').press('Enter')
  const launch = page.getByRole('button', { name: /Watch two-target tracking/ })
  await launch.press('Enter')
  const example = page.locator('.tracking-example')
  await expect(page.locator('#example-title')).toBeFocused()
  await expect(example.locator('.face-mesh')).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => page.workers().length).toBe(1)
  await expect(example.locator('.example-measures dd')).toHaveText([/°$/, /°$/, /°\/s$/])
  await expect(example.getByRole('button', { name: 'Pause' })).toBeInViewport({ ratio: .99 })
  await expect(example.getByRole('button', { name: 'Stop' })).toBeInViewport({ ratio: .99 })
  await expect(example).toHaveAttribute('data-cue', 'sunHead', { timeout: 12_000 })
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  const resume = example.getByRole('button', { name: 'Resume' })
  await expect(resume).toBeVisible()
  const progress = example.locator('progress')
  const atPause = await progress.evaluate((el: HTMLProgressElement) => el.value)
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(axe.violations.map(v => v.id)).toEqual([])
  await expect(progress).toHaveJSProperty('value', atPause)
  await resume.press('Enter')
  await expect(example).toHaveAttribute('data-cue', 'leafEyes', { timeout: 15_000 })
  await expect(example.locator('.example-progress strong')).toHaveText('1')
  await expect(example.locator('.example-report')).toHaveText('View model report', { timeout: 25_000 })
  await expect.poll(() => page.workers().length).toBe(0)
  await expect(example.locator('.example-progress strong')).toHaveText('2')
  await example.locator('.example-report').press('Enter')
  await expect(page.locator('#report-title')).toBeFocused()
  await expect(page.locator('.report-kicker')).toContainText('Simulated data')
  await expect(page.locator('.prompt-summary dd')).toHaveText([/Shift seen · [\d.]+ °/, /Shift seen · [\d.]+ °/])
  await expect(page.locator('.report-rounds, .check-answers, .tracking-example')).toHaveCount(0)
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download CSV' }).press('Enter')
  const file = await downloading
  expect(file.suggestedFilename()).toBe('steady-simulated-model.csv')
  const rows = (await readFile(await file.path(), 'utf8')).trim().split('\r\n').map(line => line.split(','))
  expect(rows).toHaveLength(2)
  const row = Object.fromEntries(rows[0].map((key, i) => [key, rows[1][i]]))
  expect(row).toMatchObject({
    source: 'simulated', activity: 'two_targets', period: 'total', shifts_seen: '2',
    sun_prompt: 'seen', leaf_prompt: 'seen', returns_seen: '', pauses: '',
  })
  for (const key of ['sun', 'leaf']) {
    const degrees = Number(row[key + '_change_deg'])
    expect(degrees).toBeGreaterThan(0)
    await expect(page.locator('.prompt-summary .' + key + ' dd')).toContainText(degrees.toFixed(1) + ' °')
  }
  await page.keyboard.press('Escape')
  await expect(launch).toBeFocused()
  await expect(page.locator('.open-report')).toHaveText('View sample report')
  expect(await journal(page)).toBeNull()
})

test('a failed model can retry or open sample data without replacing a real timer report', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.locator('.sound').press('Enter')
  for (const selector of ['.mode-card.practice', '.single-guide', '.taught-exercise', '.target-clear',
    '.movement-option:first-child', '.prepare .primary']) await page.locator(selector).press('Enter')
  await page.clock.fastForward(4500)
  await page.locator('.blur-rest').press('Enter')
  await page.locator('.finish .action.primary').press('Enter')
  await page.locator('#toggle-family').press('Enter')
  const previous = await journal(page)
  expect(previous).not.toBeNull()
  await page.evaluate(() => {
    const root = document.documentElement
    window.Worker = new Proxy(Worker, { construct() {
      root.dataset.tries = String(Number(root.dataset.tries ?? 0) + 1)
      throw new Error('Worker unavailable')
    } })
  })
  await page.locator('.open-example').press('Enter')
  await expect(page.getByRole('status')).toContainText('could not track the model')
  await page.getByRole('button', { name: 'Try again' }).press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-tries', '2')
  await page.getByRole('button', { name: 'View sample report' }).press('Enter')
  await expect(page.locator('#report-title')).toHaveText('Sample head movement report')
  await expect(page.locator('.prompt-summary')).toHaveCount(0)
  await page.locator('.back-from-report').press('Enter')
  await expect(page.locator('.open-example')).toBeFocused()
  await page.getByRole('button', { name: 'View movement report' }).press('Enter')
  await expect(page.locator('.report-overview')).toContainText('without live tracking')
  await expect(page.locator('.report-rounds li')).toHaveCount(1)
  expect(await journal(page)).toBe(previous)
})

test('a still Malayalam example stops voice capture and keeps Stop and Help available', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.sound').press('Enter')
  await page.locator('#toggle-family').press('Enter')
  await page.getByRole('switch', { name: 'Local voice commands' }).press('Enter')
  await beginCapture(page, 'en-IN')
  await page.locator('.open-example').press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
  await page.getByRole('button', { name: 'Stop' }).press('Enter')
  await expect(page.locator('.open-example')).toBeFocused()
  await page.locator('.language').press('Enter')
  await page.locator('.open-example').press('Enter')
  const example = page.locator('.tracking-example')
  await expect(example).toHaveAttribute('data-cue', 'sunEyes', { timeout: 15_000 })
  await expect(example.locator('canvas')).toHaveCount(0)
  await expect(example.locator('.example-measures dd')).toHaveText(['—', '—', '—'])
  await example.getByRole('button', { name: 'ഇടവേള' }).press('Enter')
  await expect(example.getByRole('button', { name: 'തുടരൂ' })).toBeVisible()
  await example.locator('.help-button').press('Enter')
  await expect(page.locator('.unwell-view h1')).toBeFocused()
  await expect(page.locator('.tracking-example, #family, .session-report')).toHaveCount(0)
  await expect.poll(() => page.workers().length).toBe(0)
  expect(await journal(page)).toBeNull()
})
