import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { cameraReadings } from './cameraReadings'

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio'] } })

async function open(page: Page) {
  await page.goto('/')
  await page.locator('.sound').press('Enter')
  await page.evaluate(() => document.fonts.ready)
}

async function setup(page: Page, twoTargets = false) {
  await page.locator('.mode-card.practice').press('Enter')
  await page.locator('.single-guide').press('Enter')
  if (twoTargets) await page.locator('.exercise-choice button:last-child').press('Enter')
  await page.locator('.taught-exercise').press('Enter')
  await page.locator('.target-clear').press('Enter')
  if (!twoTargets) await page.locator('.movement-option').last().press('Enter')
}

async function csv(page: Page) {
  const downloading = page.waitForEvent('download')
  await page.locator('.report-actions .secondary').press('Enter')
  const file = await downloading
  const result = await readFile(await file.path(), 'utf8')
  expect(result).not.toMatch(/timestamp|faceCenter|answer|clear|unwell|dizzy|landmark|NaN|Infinity|undefined/)
  return result.trim().split('\r\n').map(row => row.split(','))
}

for (const language of ['en', 'ml']) {
  test('Family sample works without camera or storage at 200% text in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const client = await page.context().newCDPSession(page)
    await client.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        document.documentElement.dataset.camera = 'opened'
        throw new Error('Unexpected capture')
      }
      window.print = () => { document.documentElement.dataset.print = 'requested' }
    })
    await open(page)
    if (language === 'ml') await page.locator('.language').press('Enter')
    await page.locator('#toggle-family').press('Enter')
    await page.locator('#family .open-report').press('Enter')
    await expect(page.locator('#report-title')).toBeFocused()
    await expect(page.locator('.report-kicker')).toContainText(language === 'ml' ? /മാതൃക|കൃത്രിമ|അനുകരി/ : 'Simulated data')
    await expect(page.locator('.axis-reading')).toHaveCount(3)
    await expect(page.locator('.report-rounds, #family, .mode-card, .practice-view')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    const check = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
    expect(check.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([])
    await page.locator('.report-actions .primary').press('Enter')
    await expect(page.locator('html')).toHaveAttribute('data-print', 'requested')
    const [, total] = await csv(page)
    expect(total.slice(0, 3)).toEqual(['simulated', 'sample', 'total'])
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('.site-header')).toBeHidden()
    await expect(page.locator('.report-actions')).toBeHidden()
    await expect(page.locator('.report-kicker')).toBeVisible()
    await page.emulateMedia({ media: 'screen' })
    await page.keyboard.press('Escape')
    await expect(page.locator('#family .open-report')).toBeFocused()
    await expect(page.locator('html')).not.toHaveAttribute('data-camera')
    expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
  })
}

test('the timer produces only a time report, and clearing history removes it', async ({ page }) => {
  await page.clock.install()
  await open(page)
  await setup(page, true)
  await page.locator('.prepare .primary').press('Enter')
  await page.clock.fastForward(4200)
  await page.locator('.blur-rest').press('Enter')
  await page.locator('.finish .open-report').press('Enter')
  await expect(page.locator('.report-overview')).toContainText('without live tracking')
  await expect(page.locator('.axis-reading, .speed-figures')).toHaveCount(0)
  await expect(page.locator('.report-rounds li')).toHaveCount(1)
  const [, total, first] = await csv(page)
  expect(total.slice(0, 3)).toEqual(['timer', 'two_targets', 'total'])
  expect(first.slice(7, 19)).toEqual(Array(12).fill(''))
  await page.locator('.back-from-report').press('Enter')
  await expect(page.locator('.finish .open-report')).toBeFocused()
  await page.locator('.finish .action.primary').press('Enter')
  await page.locator('#toggle-family').press('Enter')
  await expect(page.locator('#family .open-report')).toHaveText('View movement report')
  await page.getByRole('button', { name: 'Clear history and baseline' }).press('Enter')
  await page.getByRole('button', { name: /Clear these seven days/ }).press('Enter')
  await expect(page.locator('#family .open-report')).toHaveText('View sample report')
})

test('a report uses the measured axis, separates check-ins and releases the camera before export', async ({ page }) => {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(5000)
  await cameraReadings(page, 'position')
  await open(page)
  await setup(page)
  await page.locator('.prepare .switch-row').press('Enter')
  await expect.poll(async () => {
    await page.clock.runFor(200)
    return page.locator('.prepare .mirror-portrait').isVisible()
  }).toBe(true)
  await page.locator('.prepare .primary').press('Enter')
  await page.clock.runFor(3500)
  for (const pose of ['nod', 'centre']) {
    await page.evaluate(value => { document.documentElement.dataset.testPose = value }, pose)
    await page.clock.runFor(1600)
  }
  await page.clock.fastForward(30_000)
  await page.locator('.clarity-view .primary').press('Enter')
  await page.clock.runFor(150)
  await expect(page.locator('.practice-view .clock')).toHaveText('01:30')
  await page.locator('.blur-rest').press('Enter')
  await page.locator('.open-report').press('Enter')
  await expect(page.locator('.report-rounds li')).toHaveCount(2)
  await expect(page.locator('.report-overview')).toContainText('Rounds you reported')
  await expect(page.locator('.report-intro')).toContainText('Up and down')
  await expect(page.locator('.axis-reading.pitch dd').first()).toHaveText(/11\.\d °/)
  await expect(page.locator('.axis-reading.roll dd').first()).toHaveText('—')
  await expect(page.locator('.face-mesh')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() =>
    (window as Window & {testVideo?: MediaStreamTrack}).testVideo?.readyState)).toBe('ended')
  const [labels, total, first, next] = await csv(page)
  expect(total.slice(0, 3)).toEqual(['camera', 'one_target_vertical', 'total'])
  expect(Number(first[labels.indexOf('pitch_span_deg')])).toBeGreaterThan(11)
  expect(first[labels.indexOf('returns_seen')]).toBe('1')
  expect(next[labels.indexOf('pitch_span_deg')]).toBe('')
  await page.keyboard.press('Escape')
  await page.locator('.finish .action.primary').press('Enter')
  await page.locator('#toggle-family').press('Enter')
  await page.locator('#family .open-report').press('Enter')
  await expect(page.locator('.report-overview')).not.toContainText('Rounds you reported')
  await expect(page.locator('.axis-reading.pitch')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/pitch|roll|yaw|cycles|clearRounds|observedMs|faceCenter/)
  await page.reload()
  await page.locator('#toggle-family').press('Enter')
  await expect(page.locator('#family .open-report')).toHaveText('View sample report')
})

test('Stop returns home, report remains in Family, and Help always replaces a report', async ({ page }) => {
  await page.clock.install()
  await open(page)
  await setup(page)
  await page.locator('.prepare .primary').press('Enter')
  await page.clock.fastForward(2000)
  await page.getByRole('button', { name: 'Stop', exact: true }).press('Enter')
  await expect(page.locator('.home-view')).toBeVisible()
  await page.locator('#toggle-family').press('Enter')
  await page.locator('.open-report').press('Enter')
  await expect(page.locator('.report-kicker')).toContainText('Stopped')
  await page.locator('.report-nav .help-button').press('Enter')
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'unwell')
  await expect(page.locator('.session-report, #family, .practice-view')).toHaveCount(0)
})
