import { expect, test, type Page } from '@playwright/test'
import { reachPracticeSetup } from './coachFlow'

const fixture = process.env.STEADY_CAMERA
test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader',
      ...(fixture ? ['--use-file-for-fake-video-capture=' + fixture] : [])],
  },
})

async function next(page: Page, selector: string) {
  await page.locator(selector).first().press('Enter')
}
async function lesson(page: Page) {
  await next(page, '.mode-card.practice')
  await next(page, '.single-guide')
  await expect(page.locator('.coach-welcome .coach-head img')).toBeVisible()
  await next(page, '.coach-begin')
  await next(page, '.watch-example')
  await expect(page.locator('.coach-example')).toBeVisible()
}

async function geometry(page: Page, query: string) {
  return page.locator(query).evaluateAll(els => els.map(e => {
    const r = e.getBoundingClientRect()
    return [r.x, r.y + scrollY, r.width, r.height].map(Math.round)
  }))
}

for (const [choice, phrase] of [
  ['gettingUp', 'blood pressure'],
  ['rolling', 'Do not try to bring on the spinning'],
  ['unsure', 'when the dizziness starts and how long it lasts'],
] as const) {
  test('a seated user can get ' + choice + ' guidance and finish without head movements', async ({ page }) => {
    await page.clock.install()
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        document.documentElement.dataset.requested = 'yes'
        throw new Error('No media expected')
      }
    })
    await page.goto('/')
    await next(page, '.mode-card.practice')
    await expect(page.locator('.activity-menu [role=switch]')).toHaveCount(0)
    await next(page, '.activity-menu .coach-begin')
    await next(page, '[data-pattern='+choice+']')
    await expect(page.locator('#advice-copy')).toContainText(phrase)
    await expect(page.locator('h1')).toBeFocused()
    await page.clock.fastForward(180_000)
    await expect(page.locator('.coach-advice')).toBeVisible()
    await expect(page.locator('.anchor-letter,.movement-option,[role=timer]')).toHaveCount(0)
    await expect(page.locator('html')).not.toHaveAttribute('data-requested')
    await next(page, '.finish-guide')
    await expect(page.locator('.home-view')).toBeVisible()
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/rolling|gettingUp|unsure|journal|pattern/)
    await page.keyboard.press('Shift+D')
    await expect(page.locator('aside')).toContainText('No sessions yet.')
  })
}

test('offline 3D example shows a turn and nod, pauses on hide and stays watch-only', async ({ page, context }) => {
  await page.clock.install()
  await page.setViewportSize({width:390,height:844})
  await page.goto('/')
  await page.locator('#toggle-family').click()
  await expect(page.getByText('Activities and audio saved')).toBeVisible({timeout:25_000})
  await context.setOffline(true)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  await next(page,'.sound')
  await lesson(page)
  const head = page.locator('.coach-example .coach-head')
  await expect(head).toHaveAttribute('data-fixed-gaze','true')
  await expect(head).toHaveAttribute('data-renderer','webgl',{timeout:8000})
  await expect(head.locator('canvas')).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
  const buttons = '.coach-example .action-stack button, .example-target .anchor-letter'
  await expect(page.locator('.example-target .anchor-letter')).toBeInViewport({ratio:.99})
  const before = await geometry(page,buttons)
  await page.clock.fastForward(4900)
  await expect.poll(async()=>Math.abs(Number(await head.getAttribute('data-yaw')))).toBeGreaterThan(2)
  await expect(head).toHaveAttribute('data-pitch','0')
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.locator('.control-example')).toHaveText('Resume example')
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:false})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(90_000)
  await expect(head).toHaveAttribute('data-yaw','0')
  expect(await geometry(page,buttons)).toEqual(before)
  await next(page,'.control-example')
  await page.clock.fastForward(12_100)
  await expect(page.locator('.example-description p')).toContainText('nods')
  await page.clock.fastForward(3600)
  await expect.poll(async()=>Math.abs(Number(await head.getAttribute('data-pitch')))).toBeGreaterThan(2)
  await expect(head).toHaveAttribute('data-yaw','0')
  expect(await geometry(page,buttons)).toEqual(before)
  await page.clock.fastForward(180_000)
  await expect(page.locator('.control-example')).toHaveText('Watch again')
  await expect(page.locator('.taught-exercise')).toHaveText('My therapist taught me this')
  await expect(page.locator('.example-target .anchor-letter')).toHaveText('X')
  await expect(page.locator('.practice-view, .movement-option, [role=timer]')).toHaveCount(0)
  expect(await geometry(page,buttons)).toEqual(before)
  await next(page,'.control-example')
  await expect(page.locator('.example-description p')).toContainText('turns')
  await next(page,'.control-example')
  await next(page,'main .help-button')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.coach-head')).toHaveCount(0)
  await next(page,'.unwell-view button.secondary')
  await page.keyboard.press('Shift+D')
  await expect(page.locator('aside')).toContainText('No sessions yet.')
})

test('reduced motion keeps the guide static and an unavailable GPU uses local pose artwork', async ({ page }) => {
  await page.clock.install()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.addInitScript(()=>{
    const original = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type.startsWith('webgl')) return null
        return Reflect.apply(original, this, [type,...args])
      },
    })
  })
  await page.goto('/')
  await next(page,'.sound')
  await lesson(page)
  const head = page.locator('.coach-head')
  await page.clock.fastForward(5000)
  await expect(head).toHaveAttribute('data-yaw','0')
  await expect(head.locator('canvas')).toHaveCount(0)
  const picture = head.locator('image')
  await expect(picture).toHaveAttribute('href',/coach\/example\.webp/)
  const first = await picture.getAttribute('y')
  await expect(page.locator('.example-description p')).toContainText('turns')
  await page.clock.fastForward(5000)
  await expect(picture).toHaveAttribute('y', first!)
  await page.clock.fastForward(5000)
  await expect(page.locator('.example-description p')).toContainText('nods')
  await expect(picture).not.toHaveAttribute('y', first!)
  await expect(head.locator('canvas')).toHaveCount(0)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await expect(head.locator('image')).toHaveAttribute('href',/coach\/example\.webp/)
  await expect.poll(async()=>Math.abs(Number(await head.getAttribute('data-pitch')))).toBeGreaterThan(2)
  await expect(head).toHaveAttribute('data-renderer','still')
  await next(page,'.coach-example .action.primary')
  await expect(page.locator('.coach-finish')).toBeVisible()
  await expect(page.locator('.coach-finish')).toContainText('Ask a clinician')
  await expect(page.locator('.movement-option,[role=timer]')).toHaveCount(0)
})

test('repeating a step late or changing language leaves time to hear the complete narration', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await lesson(page)
  await page.clock.fastForward(10_000)
  await next(page,'.coach-example .repeat')
  await page.clock.fastForward(4000)
  await expect(page.locator('.example-description p')).toContainText('turns')
  await page.clock.fastForward(8100)
  await expect(page.locator('.example-description p')).toContainText('nods')
  await page.clock.fastForward(10_000)
  await next(page,'.language')
  await page.clock.fastForward(4000)
  await expect(page.locator('.example-description p')).toContainText('തല ഉയരുകയും താഴുകയും ചെയ്യുന്നു.')
  await page.clock.fastForward(8100)
  await expect(page.locator('.control-example')).toHaveText('വീണ്ടും കാണൂ')
})

test('a failed prompt cannot move the example controls, fixation target or help', async ({ page }) => {
  await page.clock.install()
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined })
    const load = window.fetch
    window.fetch = (input, init) => /\/(otherTurn|watchNod)\.mp3$/.test(String(input))
      ? Promise.reject(new Error('Missing local clip')) : load(input, init)
  })
  await page.goto('/')
  await lesson(page)
  await page.evaluate(()=>document.fonts.ready)
  const buttons = '.coach-example .action-stack button'
  const before = await geometry(page,buttons)
  await page.clock.fastForward(12_100)
  await expect(page.locator('.notice')).toContainText('Audio unavailable')
  expect(await geometry(page,buttons)).toEqual(before)
  await next(page,'.taught-exercise')
  await next(page,'.target-clear')
  await next(page,'.movement-option')
  await next(page,'.prepare .action.primary')
  await expect(page.locator('.notice')).toHaveCount(0)
  const controls = '.anchor-letter,.practice-view .action-stack button'
  const positions = await geometry(page,controls)
  await page.clock.fastForward(10_100)
  await expect(page.locator('.motion-axis p')).toContainText('other way')
  await expect(page.locator('.notice')).toContainText('Audio unavailable')
  expect(await geometry(page,controls)).toEqual(positions)
  await expect(page.locator('main .help-button')).toBeInViewport({ratio:0.99})
})

test('the camera mirror is opt-in and releases on departure, without creating practice history', async ({ page }) => {
  test.skip(!fixture, 'Requires a virtual camera')
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async opts => {
      const stream = await open(opts)
      const [track] = stream.getVideoTracks()
      Object.assign(window,{ mirrorTrack:track })
      return stream
    }
  })
  const track = () => page.evaluate(()=>(window as Window & {mirrorTrack?:MediaStreamTrack}).mirrorTrack?.readyState)
  await page.goto('/')
  await next(page,'.mode-card.practice')
  await next(page,'.single-guide')
  expect(await track()).toBeUndefined()
  await expect(page.locator('.coach-welcome [role=switch]')).not.toBeChecked()
  await next(page,'.coach-welcome .switch-row')
  const mirror = page.locator('.mirror-portrait .coach-head')
  await expect(mirror).toBeVisible({timeout:15000})
  await expect(mirror).toHaveAttribute('data-fixed-gaze','false')
  await expect.poll(async () => Math.abs(Number(await mirror.getAttribute('data-pitch'))) +
    Math.abs(Number(await mirror.getAttribute('data-yaw')))).toBeGreaterThan(0)
  expect(await track()).toBe('live')
  await next(page,'.coach-begin')
  await expect.poll(track).toBe('ended')
  await expect(page.locator('.coach-head')).toHaveCount(0)
  await next(page,'.practice-nav button')
  await expect(page.locator('.coach-welcome [role=switch]')).not.toBeChecked()
  expect(await track()).toBe('ended')
  await next(page,'main .help-button')
  await expect(page.locator('.unwell-view')).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('steady:journal:v1'))).toBeNull()
})

test('Help gives rest instructions without hiding family help or India emergency access', async ({ page }) => {
  await page.goto('/')
  await next(page,'.mode-card.practice')
  await reachPracticeSetup(page)
  await next(page,'main .help-button')
  const support = page.locator('.rest-support')
  await expect(support).toHaveAttribute('aria-expanded','false')
  await next(page,'.rest-support')
  await expect(page.locator('#rest-description')).toContainText('Ask someone nearby')
  await expect(page.locator('a[href="tel:112"]')).toBeVisible()
  await expect(page.locator('.emergency-warning')).toContainText('speech or vision changes')
  await expect(page.locator('.coach-head, [role=timer],.anchor-letter, .face-mesh')).toHaveCount(0)
  await next(page,'.language')
  await expect(page.locator('#rest-description')).toContainText('കിടക്കുകയോ')
  await next(page,'.rest-support')
  await expect(page.locator('#rest-description')).toBeHidden()
})
