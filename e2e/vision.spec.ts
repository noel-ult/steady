import { expect, test, type Page } from '@playwright/test'
import { cameraReadings } from './cameraReadings'
import { reachPracticeSetup } from './coachFlow'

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
  await page.getByRole('button', { name: /Seated exercises/ }).click()
  await reachPracticeSetup(page)
  await page.getByRole('button', { name: 'Side to side', exact: true }).click()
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
  await expect(page.getByRole('heading', { name: 'Keep the X clear' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Timed practice only.')
  await expect(page.getByRole('timer')).toBeVisible()
  await expect(page.locator('main .practice-mesh, .with-preview')).toHaveCount(0)
})

test('denying standing camera access keeps both check-ins usable', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Permission denied', 'NotAllowedError')
    }
  })
  await page.goto('/')
  await page.locator('.sound').click()
  await page.locator('.mode-card.standing').click()
  await page.getByRole('button', { name: 'Walk around' }).click()
  const camera = page.getByRole('switch', { name: 'Camera feedback' })
  await camera.click()
  await expect(page.locator('.camera-message')).toContainText('Camera permission declined.')
  await expect(camera).not.toBeChecked()
  await page.getByRole('button', { name: 'I feel well' }).click()
  await page.clock.fastForward(30_100)
  await page.getByRole('button', { name: 'I feel steady' }).click()
  await page.clock.fastForward(14_100)
  await expect(page.locator('.after-rise')).toBeVisible()
  await expect(page.getByText('Face in view')).toHaveCount(0)
  await page.locator('.after-rise .help-button').click()
  await expect(page.locator('.unwell-view')).toBeVisible()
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

for (const lang of ['en', 'ml']) {
  test('losing and regaining a face preserves the target, Start and Help in ' + lang, async ({ page }) => {
    await page.clock.install()
    await cameraReadings(page, 'position')
    await page.goto('/')
    if (lang === 'ml') await page.locator('.language').click()
    await page.evaluate(() => document.fonts.ready)
    const press = (query: string) => page.locator(query).first().press('Enter')
    const pose = async (name: string) => {
      await page.evaluate(value => { document.documentElement.dataset.testPose = value }, name)
      await page.clock.runFor(220)
    }
    const positions = () => page.locator('main .anchor-letter,main .switch-row,main .blur-rest,main .action-stack button')
      .evaluateAll(elements => elements.map(button => {
        const r = button.getBoundingClientRect()
        return [r.x, r.y + scrollY, r.width, r.height].map(Math.round)
      }))
    await press('.mode-card.practice')
    await reachPracticeSetup(page)
    await press('.movement-option')
    await press('.prepare .switch-row')
    await expect(page.locator('.mirror-portrait')).toBeVisible()
    for (const [width, height] of [[320,568], [360,640], [1280,720], [390,844]]) {
      await page.setViewportSize({width, height})
      const live = await positions()
      await pose('lost')
      await expect(page.locator('.mirror-portrait')).toHaveCount(0)
      expect(await positions(), 'face lost, width ' + width).toEqual(live)
      await expect(page.locator('main .help-button')).toBeInViewport({ratio:.99})
      await pose('centre')
      await expect(page.locator('.mirror-portrait')).toBeVisible()
      expect(await positions(), 'face recovered, width ' + width).toEqual(live)
    }
    await press('.prepare .primary')
    const mesh = page.locator('main .face-mesh')
    const angles = page.locator('main .angles dd')
    for (const [width, height] of [
      [320,568], [568,320], [667,375], [844,390], [1280,480], [1280,720], [390,844], [360,640],
    ]) {
      await page.setViewportSize({width, height})
      await expect(page.locator('.blur-rest')).toBeVisible()
      await expect(mesh).toBeInViewport({ratio:.99})
      const portrait = page.locator('.practice-portrait .coach-head')
      if (width >= 1088 && height > 565) {
        await expect(portrait).toBeInViewport({ratio:.99})
        expect((await mesh.boundingBox())!.height).toBeGreaterThan(150)
      } else await expect(portrait).toHaveCount(0)
      await expect(page.locator('main .angles')).toBeInViewport({ratio:.99})
      await expect(page.locator('main .anchor-letter')).toBeInViewport({ratio:.99})
      await expect(page.locator('main .help-button')).toBeInViewport({ratio:.99})
      const live = await positions()
      await pose('tilted')
      await expect(angles).toHaveText(['-0.4°', '1.1°'])
      await press('.mesh-toggle')
      await expect(mesh).toHaveCount(0)
      await expect(angles).toHaveCount(0)
      await expect(portrait).toHaveCount(0)
      expect(await positions(), 'hidden preview, width ' + width).toEqual(live)
      await press('.mesh-toggle')
      await expect(mesh).toBeVisible()
      expect(await positions(), 'restored preview, width ' + width).toEqual(live)
      await pose('lost')
      await expect(page.locator('.blur-rest')).toBeVisible()
      await expect(page.locator('main .practice-mesh')).toHaveCount(0)
      expect(await positions(), 'fixed X while lost, width ' + width).toEqual(live)
      await pose('centre')
      await expect(page.locator('.blur-rest')).toBeVisible()
      await expect(mesh).toBeVisible()
      await expect(angles).toHaveText(['0.0°', '0.0°'])
      expect(await positions(), 'fixed X on return, width ' + width).toEqual(live)
    }
    const live = await positions()
    await pose('sampleOnly')
    await expect(page.locator('main .practice-mesh')).toHaveCount(0)
    await expect(page.locator('.blur-rest')).toBeVisible()
    expect(await positions(), 'missing geometry').toEqual(live)
    await pose('centre')
    await expect(mesh).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('main .practice-mesh, .leaf-control')).toHaveCount(0)
    expect(await positions(), 'reduced motion').toEqual(live)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(page.locator('.blur-rest')).toBeVisible()
    await pose('centre')
    await expect(mesh).toBeVisible()
    expect(await positions(), 'motion restored').toEqual(live)
    await pose('lost')
    await page.clock.runFor(2300)
    expect(await videoState(page)).toBe('ended')
    await expect(page.locator('main .practice-mesh')).toHaveCount(0)
    expect(await positions(), 'fixed X after camera fallback').toEqual(live)
    await press('main .help-button')
    await expect(page.locator('.unwell-view')).toBeVisible()
  })
}

test('the landscape practice can scroll to every action by keyboard at 200% text size', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 })
  const client = await page.context().newCDPSession(page)
  await client.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
  await cameraReadings(page, 'position')
  await page.goto('/')
  await page.locator('.mode-card.practice').press('Enter')
  await reachPracticeSetup(page)
  await page.locator('.movement-option').first().press('Enter')
  await page.locator('.prepare .switch-row').press('Enter')
  await expect(page.locator('.mirror-portrait')).toBeVisible()
  await page.locator('.prepare .primary').press('Enter')
  await expect(page.locator('main .face-mesh')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(667)
  for (const action of await page.locator('main button').all()) {
    await page.keyboard.press('Tab')
    await expect(action).toBeFocused()
    await expect(action).toBeInViewport({ ratio: 0.99 })
  }
  await expect(page.locator('main .help-button')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.unwell-view')).toBeVisible()
})

test('a tap at the Help position during camera recovery cannot start a movement', async ({ page }) => {
  await page.clock.install()
  await page.setViewportSize({width:390,height:844})
  await cameraReadings(page,'position')
  await page.goto('/')
  await enableCamera(page)
  await expect(page.locator('.mirror-portrait')).toBeVisible()
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'lost' })
  await page.clock.runFor(210)
  await expect(page.locator('.mirror-portrait')).toHaveCount(0)
  const help = (await page.locator('main .help-button').boundingBox())!
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'centre' })
  await page.clock.runFor(210)
  await expect(page.locator('.mirror-portrait')).toBeVisible()
  await page.mouse.click(help.x + help.width / 2, help.y + help.height / 2)
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.practice-view')).toHaveCount(0)
  expect(await videoState(page)).toBe('ended')
})

test('a sustained speed signal triggers the spoken cue and early rest only after opt-in', async ({ page }) => {
  await cameraReadings(page, 'speed')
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
  const row = page.locator('aside dl div').filter({ has: page.getByText('Slower cues', { exact: true }) })
  await expect(row).toBeVisible()
  await expect(row.locator('dd')).toHaveText('1')
})

test('the camera counts returns on the chosen axis only, then disables video for the clarity check', async ({ page }) => {
  await page.clock.install()
  await cameraReadings(page, 'position')
  await page.goto('/')
  await page.locator('.sound').click()
  await enableCamera(page)
  await expect(page.locator('#camera-help')).toHaveText('Camera · Live')
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  const count = page.locator('main .motion-count')
  await expect(count).toContainText('0')
  const pose = async (name: string) => {
    await page.evaluate(value => { document.documentElement.dataset.testPose = value }, name)
    // Capture a new stable baseline both initially and after off-axis motion.
    await page.clock.runFor(name === 'centre' ? 950 : 400)
  }
  await pose('centre')
  await pose('nod')
  await pose('centre')
  await expect(page.locator('.motion-axis p')).toHaveText('Rest your head')
  await expect(count).toHaveCount(0)
  await page.clock.runFor(8000)
  await expect(page.locator('.practice-view')).toHaveAttribute('data-turn-stage', 'ready')
  await expect(count).toContainText('0')
  await pose('turn')
  await pose('centre')
  await expect(count).toContainText('1')
  expect(await videoState(page)).toBe('live')
  await page.clock.fastForward(30_100)
  await expect(page.locator('.clarity-view .motion-count')).toContainText('1')
  await expect(page.locator('.clarity-view .primary')).toHaveAccessibleDescription(/Tap to continue with the camera/)
  expect(await videoState(page)).toBe('live')
  expect(await page.evaluate(() => (window as Window & { testVideo?: MediaStreamTrack }).testVideo?.enabled)).toBe(false)
  await page.getByRole('button', { name: 'Stop and rest' }).click()
  await expect(page.locator('h1')).toHaveText('Rest now')
  expect(await videoState(page)).toBe('ended')
})

async function standingCamera(page: Page) {
  await page.clock.install()
  await cameraReadings(page, 'position')
  await page.goto('/')
  await page.locator('.sound').click()
  await page.getByRole('button', { name: /Check before and after standing/ }).click()
  await page.getByRole('button', { name: 'Water', exact: true }).click()
  const camera = page.getByRole('switch', { name: 'Camera feedback' })
  await expect(camera).not.toBeChecked()
  expect(await videoState(page)).toBeUndefined()
  await camera.click()
  await expect(page.locator('.camera-message')).toContainText('Face in view')
  await page.clock.runFor(400)
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'higher' })
  await page.clock.runFor(200)
  await expect(page.locator('.camera-message')).toContainText('Head movement seen')
  await expect(page.getByRole('timer')).toHaveCount(0)
  await expect(page.locator('.face-mesh, .readings')).toHaveCount(0)
  await page.getByRole('button', { name: 'I feel well', exact: true }).click()
}

for (const [width, height, size, language, timeout] of [
  [360, 640, 32, 'en', false],
  [320, 568, 16, 'ml', false],
  [640, 360, 16, 'en', false],
  [844, 390, 16, 'en', true],
] as const) {
  test('camera changes cannot move a standing confirmation under another control at ' +
    width + 'px, ' + language + ' ' + size, async ({ page }) => {
    await page.clock.install()
    await page.setViewportSize({ width, height })
    const client = await page.context().newCDPSession(page)
    await client.send('Page.setFontSizes', { fontSizes: { standard: size } })
    await cameraReadings(page, 'position')
    await page.goto('/')
    const press = (selector: string) => page.locator(selector).first().press('Enter')
    const pose = async (value: string, ms: number) => {
      await page.evaluate(name => { document.documentElement.dataset.testPose = name }, value)
      await page.clock.runFor(ms)
    }
    const actions = () => page.locator('.stand-view .action-stack button').evaluateAll(items =>
      items.map(el => {
        const {x, y, width, height} = el.getBoundingClientRect()
        return {x, y, width, height}
      }))
    const bottom = () => page.evaluate(() => window.scrollTo(0,document.body.scrollHeight))
    if (language === 'ml') await press('.language')
    await press('.mode-card.standing')
    await page.locator('.intention').last().press('Enter')
    await page.evaluate(() => document.fonts.ready)
    await bottom()
    const seated = await actions()
    await press('.seated-review .switch-row')
    const face = language === 'en' ? 'Face in view' : 'മുഖം കാണാം'
    await expect(page.locator('.camera-message')).toContainText(face)
    await pose('centre', 450)
    await bottom()
    expect(await actions(), 'camera enabled').toEqual(seated)
    await pose('lost', 2700)
    await expect(page.locator('.seated-review .switch-row')).not.toBeChecked()
    expect(await actions(), 'seated camera timeout').toEqual(seated)
    await pose('centre', 200)
    await press('.seated-review .switch-row')
    await expect(page.locator('.camera-message')).toContainText(face)
    await pose('centre', 450)
    await press('.seated-review .action.primary')
    await page.clock.runFor(30_100)
    await expect(page.locator('.standing-choice button')).toBeVisible()
    await expect(page.locator('.camera-message button')).toBeVisible()
    await bottom()
    const ready = await actions()
    const off = (await page.locator('.camera-message button').boundingBox())!
    if (timeout) {
      await page.clock.runFor(60_100)
      await page.mouse.click(off.x + off.width / 2, off.y + off.height / 2)
    } else {
      await pose('lost', 300)
      expect(await actions(), 'temporary loss').toEqual(ready)
      await page.clock.runFor(2200)
    }
    await expect.poll(() => videoState(page)).toBe('ended')
    await expect(page.locator('.standing-choice button')).toBeVisible()
    expect(await actions(), 'camera off at readiness').toEqual(ready)
    const stay = ready[1]
    await page.mouse.click(stay.x + stay.width / 2, stay.y + stay.height / 2)
    await expect(page.locator('.home-view')).toBeVisible()
    await expect(page.locator('.rising-view')).toHaveCount(0)
  })
}

test('standing feedback cannot advance the guide and shuts off without an answer after rising', async ({ page }) => {
  await standingCamera(page)
  await page.clock.runFor(30_100)
  await expect(page.getByRole('button', { name: 'I feel steady', exact: true })).toBeVisible()
  await page.evaluate(() => { document.documentElement.dataset.testPose = 'centre' })
  await page.clock.runFor(200)
  await expect(page.locator('.camera-message')).toContainText('Head movement seen')
  await page.getByRole('button', { name: 'I feel steady', exact: true }).click()
  await page.clock.runFor(14_100)
  await expect(page.locator('.after-rise')).toBeVisible()
  expect(await videoState(page)).toBe('live')
  await page.clock.runFor(30_100)
  await expect.poll(() => videoState(page)).toBe('ended')
  await expect(page.locator('.after-rise')).toBeVisible()
  await expect(page.locator('.home-view')).toHaveCount(0)
})

for (const exit of ['help', 'hide']) {
  test('standing camera stops immediately on ' + exit, async ({ page }) => {
    await standingCamera(page)
    expect(await videoState(page)).toBe('live')
    if (exit === 'help') {
      await page.locator('main .help-button').click()
      await expect(page.locator('.unwell-view')).toBeVisible()
    } else {
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
    }
    await expect.poll(() => videoState(page)).toBe('ended')
    await expect(page.getByText('Head movement seen')).toHaveCount(0)
  })
}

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
    const mesh = page.getByRole('main').getByRole('img', { name: 'Live face landmarks' })
    await expect(mesh).toBeInViewport({ ratio: 0.99 })
    await expect(page.locator('main .angles dt')).toHaveText(['Yaw', 'Pitch'])
    await expect(page.locator('main .angles dd')).toHaveText([/^-?\d+\.\d°$/, /^-?\d+\.\d°$/])
    await expect(page.locator('main .demo-label')).toHaveCount(0)
    await family.click()
    const panel = page.getByRole('complementary')
    await expect(panel.getByText('Live', { exact: true })).toBeVisible()
    await expect(panel.locator('.speed-reading')).toHaveText(/^\d+\.\d °\/s$/)
    await expect(panel.getByText(/^\d+ fps$/)).toBeVisible()
    await expect(panel.locator('.face-mesh')).toBeVisible()
    await expect(mesh).toHaveCount(0)
    await expect(page.locator('.blur-rest')).toBeVisible()
    await expect(page.locator('.leaf-control, .leaves')).toHaveCount(0)
    // Give the real model time to establish coverage before entering Help.
    await expect(page.getByRole('timer')).toHaveText(/01:5[0-8]/)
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

  test('the Malayalam target stays fixed with live tracking, the wireframe toggle and the drawer', async ({ page }) => {
    await page.goto('/')
    await page.locator('.sound').click()
    await enableCamera(page)
    await expect(page.locator('#camera-help')).toHaveText('Camera · Live', { timeout: 15_000 })
    await page.locator('.language').click()
    await page.locator('main .action.primary').click()
    // Chromium can round a percentage layout by 1/64th of a CSS pixel.
    // Compare the rendered pixel bounds, just as for the timer-only path.
    const targetAndControls = () => page.locator('.anchor-letter, main .action-stack button')
      .evaluateAll(items => items.map(e => {
        const { x, y, width, height } = e.getBoundingClientRect()
        return [x, y, width, height].map(n => Math.round(n * devicePixelRatio))
      }))
    const control = page.locator('main .mesh-toggle')
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [320, 568], [390, 844], [667, 375], [844, 390], [1280, 480], [1088, 720], [1280, 720], [1366, 768],
    ]) {
      await page.setViewportSize({ width, height })
      await expect(control).toBeVisible()
      await expect(page.locator('main .face-mesh')).toBeInViewport({ ratio: 0.99 })
      const position = await targetAndControls()
      expect(position).toHaveLength(4)
      await control.click()
      await expect(page.locator('main .face-mesh')).toHaveCount(0)
      expect(await targetAndControls()).toEqual(position)
      await control.click()
      expect(await targetAndControls()).toEqual(position)
      await page.locator('#toggle-family').click()
      expect(await targetAndControls()).toEqual(position)
      await expect(page.locator('main .face-mesh')).toHaveCount(0)
      await expect(page.locator('main .help-button')).toBeInViewport({ ratio: 0.99 })
      await page.locator('#toggle-family').click()
      await expect(page.locator('main .face-mesh')).toBeInViewport({ ratio: 0.99 })
      expect(await targetAndControls()).toEqual(position)
      await expect(page.locator('.blur-rest')).toBeInViewport({ratio:.99})
    }
    await page.locator('main .help-button').click()
    await expect(page.locator('.leaves, .face-mesh')).toHaveCount(0)
  })
})
