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

// Wrap the fake camera and detector after cameraReadings installs them. A
// browser may grant access once and refuse a new request between exercises.
async function watchCamera(page: Page, grants = 1) {
  const probe = await page.evaluateHandle(limit => {
    const state = { requests: 0, frames: 0, tracks: [] as MediaStreamTrack[] }
    const media = navigator.mediaDevices
    const request = media.getUserMedia.bind(media)
    media.getUserMedia = async constraints => {
      if (++state.requests > limit) throw new DOMException('Camera permission expired', 'NotAllowedError')
      const stream = await request(constraints)
      state.tracks.push(...stream.getVideoTracks())
      return stream
    }
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker, args) {
        if (args[0]?.bitmap) state.frames++
        return Reflect.apply(send, worker, args)
      },
    })
    return state
  }, grants)
  return () => probe.evaluate(({ requests, frames, tracks }) => ({
    requests, frames, tracks: tracks.map(track => track.readyState === 'ended' ? 'ended' : track.enabled ? 'live' : 'standby'),
  }))
}

async function firstCheck(page: Page, grants = 1) {
  await open(page, true)
  const camera = await watchCamera(page, grants)
  await prepare(page, ['turn', 'verticalShift'])
  await enableCamera(page)
  await enter(page, '.prepare .primary')
  await page.clock.runFor(1200)
  await page.clock.fastForward(31_000)
  // A delayed video callback can reschedule the overdue activity tick.
  await page.clock.runFor(200)
  await expect(page.locator('.clarity-view')).toBeVisible()
  expect(await camera()).toMatchObject({ requests: 1, tracks: ['standby'] })
  return camera
}

async function fileRows(page: Page) {
  await enter(page, '.finish .open-report')
  const download = page.waitForEvent('download')
  await enter(page, '.report-actions .secondary')
  const csv = await readFile(await (await download).path(), 'utf8')
  const [fields, ...rows] = csv.trim().split('\r\n').map(line => line.split(','))
  return rows.map(row => Object.fromEntries(fields.map((field, i) => [field, row[i]])))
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

test('one permission grant tracks all four exercises, suspends on rests and separates the two axes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, true)
  const camera = await watchCamera(page)
  await prepare(page, skills)
  await enableCamera(page)
  const active = page.locator('.practice-view')
  const pose = async (key: string, ms: number) => {
    await page.evaluate(value => { document.documentElement.dataset.testPose = value }, key)
    await page.clock.runFor(ms)
  }
  for (const [i, skill] of skills.entries()) {
    await enter(page, i ? '.start-skill' : '.prepare .primary')
    if (i) {
      // A missing face must not consume the next exercise's opening cue.
      await pose('lost', 1500)
      await expect(page.locator('.camera-connect')).toBeVisible()
      await expect(page.locator('[role=timer], .practice-view, .motion-axis')).toHaveCount(0)
      await pose('centre', 150)
    }
    await expect.poll(async () => {
      await page.clock.runFor(150)
      return active.locator('.face-mesh').isVisible()
    }).toBe(true)
    await expect(active).toHaveAttribute('data-skill', skill)
    await expect(active.locator('.clock')).toHaveText(['02:00', '01:30', '01:00', '00:30'][i])
    expect(await camera()).toMatchObject({ requests: 1, tracks: ['live'] })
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
    // Reach the scheduled rest with regular frames for both cue sequences.
    await page.clock.runFor(i < 2 ? 15_000 : 6800)
    await expect(active.locator('h1')).toHaveText('Relax and rest')
    const held = await camera()
    expect(held.tracks).toEqual(['standby'])
    expect(held.frames).toBeGreaterThan(0)
    // Looking away for longer than the active face-loss timeout is fine here.
    await pose('lost', 3500)
    expect(await camera()).toEqual(held)
    await page.clock.fastForward(7000)
    await expect(page.locator('.clarity-view')).toBeVisible()
    if (i === skills.length - 1) {
      expect(await camera()).toMatchObject({ requests: 1, tracks: ['ended'] })
      await enter(page, '.clarity-view .primary')
    } else {
      await page.clock.runFor(3200)
      await enter(page, '.clarity-view .primary')
      await expect(page.locator('.next-skill .start-timed')).toBeVisible()
      await page.clock.runFor(3200)
      expect(await camera()).toEqual(held)
    }
  }
  await expect(page.locator('.finish .motion-totals strong')).toHaveText(['2', '4'])
  const [total, ...rounds] = await fileRows(page)
  expect(total).toMatchObject({ source: 'camera', activity: 'guided_routine', returns_seen: '2', shifts_seen: '4', tracking_losses: '0' })
  expect(rounds.map(r => r.activity)).toEqual(activities)
  for (const [i, row] of rounds.entries()) {
    expect(row.source).toBe('camera')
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
  const camera = await firstCheck(page)
  await enter(page, '.clarity-view .primary')
  expect((await camera()).tracks).toEqual(['standby'])
  await enter(page, '.start-timed')
  await page.clock.runFor(1000)
  expect(await camera()).toMatchObject({ requests: 1, tracks: ['ended'] })
  await expect(page.locator('.practice-view')).toHaveAttribute('data-skill', 'verticalShift')
  await expect(page.locator('.face-mesh')).toHaveCount(0)
  await enter(page, '.practice-view .help-button')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.practice-view, .shift-targets, [role=timer], .coach-head')).toHaveCount(0)
})

test('Help from a check-in releases the camera in standby and cancels the remaining exercises', async ({ page }) => {
  const camera = await firstCheck(page)
  await enter(page, '.clarity-view .help-button')
  await expect(page.locator('.unwell-view')).toBeVisible()
  expect(await camera()).toMatchObject({ requests: 1, tracks: ['ended'] })
  await page.clock.fastForward(120_000)
  await expect(page.locator('.practice-view, .next-skill, .camera-connect, [role=timer]')).toHaveCount(0)
  expect((await camera()).requests).toBe(1)
})

test('pausing a scheduled rest releases the reused camera and resuming rest keeps it off', async ({ page }) => {
  const camera = await firstCheck(page)
  await enter(page, '.clarity-view .primary')
  await enter(page, '.start-skill')
  await page.clock.runFor(1000)
  const active = page.locator('.practice-view')
  await expect(active.locator('.face-mesh')).toBeVisible()
  await page.clock.runFor(20_000)
  await expect(active.locator('h1')).toHaveText('Relax and rest')
  expect((await camera()).tracks).toEqual(['standby'])
  await active.getByRole('button', { name: 'Pause', exact: true }).press('Enter')
  const released = await camera()
  expect(released).toMatchObject({ requests: 1, tracks: ['ended'] })
  await active.getByRole('button', { name: 'Resume', exact: true }).press('Enter')
  await page.clock.fastForward(10_000)
  await expect(page.locator('.clarity-view')).toBeVisible()
  expect(await camera()).toEqual(released)
})

test('a picture exercise that ends movement early lets the user look away until the next tap', async ({ page }) => {
  await open(page, true)
  const camera = await watchCamera(page)
  await prepare(page, ['sideShift', 'verticalShift'])
  await enableCamera(page)
  await enter(page, '.prepare .primary')
  await page.clock.runFor(11_200)
  const active = page.locator('.practice-view')
  await expect(active).toHaveAttribute('data-shift-cue', 'restHead')
  await expect(active.getByRole('status')).toHaveText('Camera · Paused')
  const held = await camera()
  expect(held).toMatchObject({ requests: 1, tracks: ['standby'] })
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'lost' })
  await page.clock.runFor(3400)
  expect(await camera()).toEqual(held)
  await page.clock.fastForward(16_000)
  await enter(page, '.clarity-view .primary')
  expect(await camera()).toEqual(held)
  await enter(page, '.start-skill')
  await page.clock.runFor(3200)
  await expect(page.locator('.camera-connect h1')).toBeFocused()
  await expect(page.locator('[role=timer]')).toHaveCount(0)
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'centre' })
  await page.clock.runFor(300)
  await expect(active).toHaveAttribute('data-skill', 'verticalShift')
  await expect(active.locator('.clock')).toHaveText('00:30')
  await expect(active.locator('.face-mesh')).toBeVisible()
  expect(await camera()).toMatchObject({ requests: 1, tracks: ['live'] })
  await enter(page, '.practice-view .help-button')
  expect((await camera()).tracks).toEqual(['ended'])
})

test('a tap repeated at the camera retry position cannot confirm a new exercise', async ({ page }) => {
  const camera = await firstCheck(page, 2)
  await enter(page, '.clarity-view .primary')
  await page.clock.fastForward(61_000)
  await expect(page.locator('.retry-camera')).toBeVisible()
  // Use a fixed event interval so even a busy CI runner reproduces a double tap.
  const tap = (selector: string, stamp: number) => page.locator(selector).evaluate((button, stamp) => {
    const click = new MouseEvent('click', { bubbles: true, detail: 1, cancelable: true, clientX: 90, clientY: 350 })
    Object.defineProperty(click, 'timeStamp', { value: stamp })
    button.dispatchEvent(click)
  }, stamp)
  await tap('.retry-camera', 90_000)
  await expect.poll(async () => {
    await page.clock.runFor(150)
    return page.locator('.camera-ready').isVisible()
  }).toBe(true)
  await tap('.start-skill', 90_220)
  await expect(page.locator('.camera-ready')).toBeVisible()
  await expect(page.locator('.practice-view, [role=timer]')).toHaveCount(0)
  await tap('.start-skill', 90_600)
  await expect(page.locator('.practice-view .clock')).toHaveText('00:30')
  await enter(page, '.practice-view .help-button')
  expect((await camera()).tracks).toEqual(['ended', 'ended'])
})

test('an idle check-in releases the camera and retry previews the same exercise before starting', async ({ page }) => {
  const camera = await firstCheck(page, 2)
  // The clarity question and target check share the same privacy deadline.
  await page.clock.fastForward(30_000)
  await enter(page, '.clarity-view .primary')
  const next = page.locator('.next-skill')
  await expect(next.locator('h1')).toHaveText('High and low')
  await page.clock.fastForward(28_000)
  expect((await camera()).tracks).toEqual(['standby'])
  await page.clock.fastForward(3000)
  expect(await camera()).toMatchObject({ requests: 1, tracks: ['ended'] })
  await expect(next.locator('.retry-camera')).toBeVisible()
  await enter(page, '.retry-camera')
  await expect(next.locator('.start-skill')).toBeDisabled()
  await expect(next.locator('.start-skill')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.practice-view, [role=timer]')).toHaveCount(0)
  await expect.poll(async () => {
    await page.clock.runFor(150)
    return next.locator('.camera-ready').isVisible()
  }).toBe(true)
  await expect(next.locator('h1')).toHaveText('High and low')
  await expect(next.locator('.start-skill')).toBeFocused()
  await expect(page.locator('[role=timer], .practice-view')).toHaveCount(0)
  expect(await camera()).toMatchObject({ requests: 2, tracks: ['ended', 'live'] })
  await enter(page, '.start-skill')
  await page.clock.runFor(300)
  await expect(page.locator('.practice-view')).toHaveAttribute('data-skill', 'verticalShift')
  await expect(page.locator('.practice-view .face-mesh')).toBeVisible()
  await expect(page.locator('.practice-view .clock')).toHaveText('00:30')
  await page.getByRole('button', { name: 'Stop', exact: true }).press('Enter')
  expect(await camera()).toMatchObject({ requests: 2, tracks: ['ended', 'ended'] })
})

test('hiding the page while the camera wakes prevents a late exercise start', async ({ page }) => {
  const camera = await firstCheck(page)
  await enter(page, '.clarity-view .primary')
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'lost' })
  await enter(page, '.start-skill')
  await page.clock.runFor(500)
  await expect(page.locator('.camera-connect')).toBeVisible()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'))
    document.documentElement.dataset.testPose = 'centre'
  })
  await expect(page.locator('.next-skill .retry-camera')).toBeVisible()
  expect(await camera()).toMatchObject({ requests: 1, tracks: ['ended'] })
  await page.clock.fastForward(15_000)
  await expect(page.locator('.next-skill h1')).toHaveText('High and low')
  await expect(page.locator('.camera-connect, .practice-view, [role=timer]')).toHaveCount(0)
})

test('a failed wake and a denied retry do not silently start the next round or invent camera data', async ({ page }) => {
  const camera = await firstCheck(page)
  await enter(page, '.clarity-view .primary')
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'lost' })
  await enter(page, '.start-skill')
  await page.clock.runFor(12_500)
  const next = page.locator('.next-skill')
  await expect(next.getByRole('status')).toHaveText('Face tracking was lost.')
  await expect(next.locator('.retry-camera')).toBeVisible()
  expect(await camera()).toMatchObject({ requests: 1, tracks: ['ended'] })
  await enter(page, '.retry-camera')
  await expect(next.getByRole('status')).toHaveText('Camera permission declined.')
  await expect(next.locator('.retry-camera')).toBeVisible()
  await page.clock.fastForward(60_000)
  expect(await camera()).toMatchObject({ requests: 2, tracks: ['ended'] })
  await expect(page.locator('[role=timer], .practice-view')).toHaveCount(0)
  await expect(next.locator('h1')).toHaveText('High and low')
  await enter(page, '.start-skill')
  await expect(page.locator('.practice-view .clock')).toHaveText('00:30')
  await page.clock.fastForward(31_000)
  await enter(page, '.clarity-view .primary')
  const [total, first, second] = await fileRows(page)
  expect(total.source).toBe('mixed')
  expect(first).toMatchObject({ source: 'camera', activity: 'one_target_horizontal' })
  expect(second).toMatchObject({ source: 'timer', activity: 'two_targets_vertical', observed_s: '0.000', shifts_seen: '' })
})
