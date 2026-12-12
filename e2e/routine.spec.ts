import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { cameraReadings } from './cameraReadings'

test.use({ launchOptions: { args: [
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader', '--mute-audio',
] } })

const skills = ['turn', 'nod', 'sideShift', 'verticalShift'] as const
const activities = ['one_target_horizontal', 'one_target_vertical', 'two_targets_horizontal', 'two_targets_vertical']

async function enter(page: Page, selector: string) {
  await page.locator(selector).press('Enter')
}

async function open(page: Page, camera = false, language = 'en') {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(5000)
  if (camera) await cameraReadings(page, 'position')
  else await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.capture = 'yes'
      throw new Error('No camera expected')
    }
  })
  await page.goto('/')
  if (language === 'ml') await enter(page, '.language')
  await enter(page, '.mode-card.practice')
  await expect(page.locator('.activity-menu h1')).toBeFocused()
  await page.evaluate(() => document.fonts.ready)
}

async function prepare(page: Page, subset: readonly string[]) {
  await enter(page, '.choose-routine')
  await expect(page.locator('.taught-set')).toBeDisabled()
  await expect(page.locator('.skill-options [aria-pressed=true]')).toHaveCount(0)
  for (const name of subset.slice().reverse()) await enter(page, '[data-skill="' + name + '"]')
  await expect(page.locator('.plan-size')).toContainText(subset.length + ' / 4')
  await enter(page, '.taught-set')
  await expect(page.locator('.coach-target')).toBeVisible()
  await expect(page.locator('main .face-mesh, main [role=timer]')).toHaveCount(0)
  await enter(page, '.target-clear')
  await expect(page.locator('.routine-prepare .switch-row')).not.toBeChecked()
  await expect(page.locator('.plan-review li')).toHaveCount(subset.length)
}

async function enableCamera(page: Page) {
  await enter(page, '.prepare .switch-row')
  await expect.poll(async () => {
    await page.clock.runFor(200)
    return page.locator('.mirror-portrait').isVisible()
  }).toBe(true)
}

async function fileRows(page: Page) {
  await enter(page, '.finish .open-report')
  const download = page.waitForEvent('download')
  await enter(page, '.report-actions .secondary')
  const csv = await readFile(await (await download).path(), 'utf8')
  const [fields, ...rows] = csv.trim().split('\r\n').map(line => line.split(','))
  return rows.map(row => Object.fromEntries(fields.map((field, i) => [field, row[i]])))
}

async function trackReleased(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as Window & { testVideo?: MediaStreamTrack }).testVideo?.readyState))
    .toBe('ended')
}

async function targetPositions(page: Page) {
  return page.locator('.practice-view .picture > div, .practice-view .help-button').evaluateAll(els =>
    els.map(el => {
      const r = el.getBoundingClientRect()
      return [r.left, r.top + scrollY, r.width, r.height].map(Math.round)
    }))
}

test('an offline tour demonstrates four distinct tasks, pauses without restarting, and ends with no data', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await enter(page, '.mode-card.practice')
  await enter(page, '.watch-set')
  const tour = page.locator('.watch-routine')
  const head = tour.locator('.coach-head')
  const next = '.tour-controls .tool:last-child'
  await expect(tour).toHaveAttribute('data-skill', 'turn')
  await expect(tour.locator('.anchor-letter')).toBeVisible()
  await page.clock.fastForward(12_100)
  await expect(tour).toHaveAttribute('data-skill', 'nod')
  await enter(page, '.control-example')
  await page.clock.fastForward(120_000)
  await expect(tour).toHaveAttribute('data-skill', 'nod')
  await expect(tour.locator('.tool.square').last()).toBeDisabled()
  await expect(tour.locator('.tour-controls .tool').first()).toBeDisabled()
  await enter(page, '.control-example')
  await enter(page, next)
  await expect(tour).toHaveAttribute('data-skill', 'sideShift')
  await expect(tour.locator('.picture')).toHaveCount(2)
  await page.clock.fastForward(12_100)
  await expect(tour).toHaveAttribute('data-skill', 'verticalShift')
  await expect(tour.locator('.stacked-targets .picture')).toHaveCount(2)
  for (const [ms, target, eyes, pitch] of [
    [1400, 'sun', -12, 0], [4200, 'sun', -12, -12], [2000, 'leaf', 12, -12], [3900, 'leaf', 12, 12],
  ] as const) {
    await page.clock.fastForward(ms)
    await expect(head).toHaveAttribute('data-gaze-pitch', String(eyes))
    await expect(head).toHaveAttribute('data-pitch', String(pitch))
    await expect(tour.locator('.picture.' + target)).toHaveAttribute('data-active', 'true')
  }
  await page.clock.fastForward(60_000)
  await expect(tour.locator('.rewatch-set')).toBeVisible()
  await expect(page.locator('.practice-view, main [role=timer], .face-mesh')).toHaveCount(0)
  await enter(page, '.finish-guide')
  await expect(page.locator('.activity-menu')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-capture')
  expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
})

for (const language of ['en', 'ml']) {
  test('a timer-only four-part routine waits for every check and exports no invented readings in ' + language, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page, false, language)
    await prepare(page, skills)
    const names = await page.locator('.plan-review strong').allTextContents()
    await enter(page, '.prepare .primary')
    const active = page.locator('.practice-view')
    for (const [i, skill] of skills.entries()) {
      if (i) {
        await page.clock.fastForward(300_000)
        await expect(page.locator('.next-skill')).toBeVisible()
        await expect(page.locator('[role=timer], .start-timed')).toHaveCount(0)
        await enter(page, '.start-skill')
      }
      await expect(active).toHaveAttribute('data-skill', skill)
      await expect(active.locator('.clock')).toHaveText(['02:00', '01:30', '01:00', '00:30'][i])
      await expect(active.locator('.anchor-letter')).toHaveCount(i < 2 ? 1 : 0)
      await expect(active.locator('.picture')).toHaveCount(i >= 2 ? 2 : 0)
      await expect(active.locator('.help-button')).toBeInViewport({ ratio: 1 })
      if (skill === 'verticalShift') {
        const initial = await targetPositions(page)
        expect(initial[0][0]).toBe(initial[1][0])
        expect(initial[0][1] + initial[0][3]).toBeLessThan(initial[1][1])
        await page.clock.fastForward(4100)
        await expect(active.locator('.motion-axis p')).toContainText(language === 'ml' ? 'ഉയർത്തൂ' : 'lift')
        await page.clock.fastForward(5200)
        await page.clock.fastForward(4200)
        await expect(active.locator('.motion-axis p')).toContainText(language === 'ml' ? 'താഴ്ത്തൂ' : 'lower')
        expect(await targetPositions(page)).toEqual(initial)
      }
      await page.clock.fastForward(120_000)
      await expect(page.locator('.clarity-view .review-kicker')).toContainText(names[i])
      await expect(page.locator('[role=timer], .motion-count, .face-mesh')).toHaveCount(0)
      await enter(page, '.clarity-view .primary')
    }
    await expect(page.locator('.finish .clear-count')).toHaveText('4')
    await expect(page.locator('.finish .motion-totals')).toHaveCount(0)
    const [total, ...rounds] = await fileRows(page)
    expect(total).toMatchObject({ activity: 'guided_routine', source: 'timer', focus_s: '80.000' })
    expect(rounds.map(r => r.activity)).toEqual(activities)
    for (const r of [total, ...rounds]) expect(r).toMatchObject({ observed_s: '0.000', returns_seen: '', shifts_seen: '' })
    await expect(page.locator('.report-rounds li')).toHaveCount(4)
    await expect(page.locator('html')).not.toHaveAttribute('data-capture')
  })
}

test('a live routine keeps the right axis, releases the stream between tasks and exports separate totals', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, true)
  await prepare(page, skills)
  await enableCamera(page)
  const active = page.locator('.practice-view')
  const pose = async (key: string, ms: number) => {
    await page.evaluate(value => { document.documentElement.dataset.testPose = value }, key)
    await page.clock.runFor(ms)
  }
  for (const [i, skill] of skills.entries()) {
    await enter(page, i ? '.start-skill' : '.prepare .primary')
    await expect(active).toHaveAttribute('data-skill', skill)
    // Let the virtual video device open before advancing its frame clock.
    await expect.poll(async () => {
      await page.clock.runFor(150)
      return active.locator('.face-mesh').isVisible()
    }).toBe(true)
    await pose('centre', 4000)
    const direction = i % 2 ? 'nod' : 'turn'
    if (i < 2) {
      await pose(direction, 900)
      await pose('centre', 900)
      await expect(active.locator('.motion-count strong')).toHaveText('1')
    } else {
      const initial = await targetPositions(page)
      await expect(active).toHaveAttribute('data-shift-cue', 'sunHead')
      await pose(direction, 900)
      await expect(active.locator('.motion-count strong')).toHaveText('1')
      await pose(direction, 8200)
      await expect(active).toHaveAttribute('data-shift-cue', 'leafHead')
      await pose('centre', 950)
      await expect(active.locator('.motion-count strong')).toHaveText('2')
      expect(await targetPositions(page)).toEqual(initial)
      if (skill === 'verticalShift') {
        await enter(page, '.mesh-toggle')
        await expect(active.locator('.face-mesh')).toHaveCount(0)
        expect(await targetPositions(page)).toEqual(initial)
      }
    }
    await page.clock.fastForward(31_000)
    await expect(page.locator('.clarity-view')).toBeVisible()
    await trackReleased(page)
    await enter(page, '.clarity-view .primary')
    if (i < 3) {
      await expect(page.locator('.next-skill .start-timed')).toBeVisible()
      await trackReleased(page)
    }
  }
  await expect(page.locator('.finish .motion-totals strong')).toHaveText(['2', '4'])
  const [total, ...rounds] = await fileRows(page)
  expect(total).toMatchObject({ activity: 'guided_routine', returns_seen: '2', shifts_seen: '4' })
  expect(rounds.map(r => r.activity)).toEqual(activities)
  for (const [i, row] of rounds.entries()) {
    expect(row.returns_seen).toBe(i < 2 ? '1' : '')
    expect(row.shifts_seen).toBe(i < 2 ? '' : '2')
    // Nine 100 ms frames at 12° are filtered with alpha .25. The longer
    // shift hold converges to 12° at the precision used by the export.
    const span = i < 2 ? (12 * (1 - .75 ** 9)).toFixed(3) : '12.000'
    expect(row.yaw_span_deg).toBe(i % 2 ? '0.000' : span)
    expect(row.pitch_span_deg).toBe(i % 2 ? span : '0.000')
  }
  await expect(page.locator('.prompt-line')).toHaveCount(2)
})

test('choosing the timer on a new skill keeps the camera off and Help interrupts immediately', async ({ page }) => {
  await open(page, true)
  await prepare(page, ['turn', 'verticalShift'])
  await enableCamera(page)
  await enter(page, '.prepare .primary')
  await page.clock.fastForward(35_000)
  // A delayed video callback can reschedule the overdue activity tick.
  await page.clock.runFor(200)
  await enter(page, '.clarity-view .primary')
  await trackReleased(page)
  await enter(page, '.start-timed')
  await page.clock.runFor(1000)
  await trackReleased(page)
  await expect(page.locator('.practice-view')).toHaveAttribute('data-skill', 'verticalShift')
  await expect(page.locator('.face-mesh')).toHaveCount(0)
  await enter(page, '.practice-view .help-button')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.practice-view, .shift-targets, [role=timer], .coach-head')).toHaveCount(0)
})
