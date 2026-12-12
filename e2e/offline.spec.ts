import { expect, test, type Page } from '@playwright/test'
import { reachPracticeSetup } from './coachFlow'

async function observeAudio(page: Page, locale: string) {
  await page.addInitScript(lang => {
    localStorage.setItem('steady:locale', lang)
    const start = AudioBufferSourceNode.prototype.start
    const frames: number[] = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      frames.push(this.buffer?.length ?? 0)
    }
    Object.assign(window, { testFrames: frames })
  }, locale)
  return () => page.evaluate(() => (window as Window & { testFrames?: number[] }).testFrames ?? [])
}

for (const locale of ['en-IN', 'ml-IN']) {
  test('Repeat replays the current offline instruction in ' + locale, async ({ page, context }) => {
    await page.clock.install()
    const plays = await observeAudio(page, locale)
    const invalidRequests: string[] = []
    page.on('request', r => {
      if (decodeURIComponent(r.url()).includes('[object Object]')) invalidRequests.push(r.url())
    })
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await context.setOffline(true)
    for (const screen of ['practice', 'prepare', 'standing']) {
      const response = await page.reload()
      expect(response?.fromServiceWorker()).toBe(true)
      if (screen === 'prepare') {
        // Isolate the setup recording from the newly added welcome and lesson prompts.
        await page.locator('.sound').click()
        await page.locator('.mode-card.practice').click()
        await reachPracticeSetup(page)
        await page.locator('.sound').click()
      } else await page.locator('.mode-card.' + screen).click()
      await expect.poll(plays).toHaveLength(1)
      const [length] = await plays()
      expect(length).toBeGreaterThan(0)
      await page.clock.fastForward(1_600)
      await page.locator('main .repeat').click()
      await expect.poll(plays).toEqual([length, length])
      await expect(page.locator('.notice')).toHaveCount(0)
    }
    expect(invalidRequests).toEqual([])
  })
}

test('offline two-target narration follows the example, then the eyes and head, with one rest', async ({ page, context }) => {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(5000)
  const plays = await observeAudio(page, 'ml-IN')
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  // Malayalam has distinct lengths for all four directions. Compare playback
  // with real offline clips, since downloads include the unselected options.
  const lengths = await page.evaluate(async () => {
    const ctx = new AudioContext()
    const frames: Record<string, number> = {}
    for (const cue of ['activitiesIntro', 'vorIntro', 'shiftIntro', 'shiftExample', 'watchEnd', 'shiftCheck', 'shiftGuide',
      'sunEyes', 'sunHead', 'leafEyes', 'leafHead', 'restHead', 'shiftReview', 'shiftStop']) {
      const response = await fetch('/audio/ml-IN/' + cue + '.mp3')
      frames[cue] = (await ctx.decodeAudioData(await response.arrayBuffer())).length
    }
    await ctx.close()
    return frames
  })
  const expected: number[] = []
  async function step(trigger: string | number, cue: string) {
    if (typeof trigger === 'number') await page.clock.fastForward(trigger)
    else await page.locator(trigger).press('Enter')
    expected.push(lengths[cue])
    await expect.poll(plays).toEqual(expected)
  }
  await step('.mode-card.practice', 'activitiesIntro')
  await step('.single-guide', 'vorIntro')
  await step('.exercise-choice button:last-child', 'shiftIntro')
  await step('.live-start', 'shiftExample')
  await step(12_100, 'watchEnd')
  await step('.taught-exercise', 'shiftCheck')
  await step('.target-clear', 'shiftGuide')
  await step('.prepare .action.primary', 'sunEyes')
  await step(4000, 'sunHead')
  await step(5000, 'leafEyes')
  await step(4000, 'leafHead')
  await step(5000, 'restHead')
  await page.clock.fastForward(2000)
  await step(10_000, 'shiftReview')
  await step('.clarity-view .action.secondary', 'shiftStop')
})

test('returning during a rise restores only the follow-up cue and describes what to do if dizzy', async ({ page }) => {
  await page.clock.install()
  const plays = await observeAudio(page, 'en-IN')
  await page.goto('/')
  // Compare real playback with the bundled recordings, including cached replays.
  const [rise, followUp] = await page.evaluate(async () => {
    const ctx = new AudioContext()
    const frames = await Promise.all(['rising', 'afterRise'].map(async cue => {
      const response = await fetch('/audio/en-IN/' + cue + '.mp3')
      return (await ctx.decodeAudioData(await response.arrayBuffer())).length
    }))
    await ctx.close()
    return frames
  })
  expect(rise).not.toBe(followUp)
  await page.locator('.mode-card.standing').click()
  await page.getByRole('button', { name: 'Water' }).click()
  await page.getByRole('button', { name: 'I feel well', exact: true }).click()
  await page.clock.fastForward(30_100)
  await page.getByRole('button', { name: 'I feel steady', exact: true }).click()
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toBeFocused()
  await expect(heading).toHaveAccessibleName(/If you choose to stand.*Rise slowly/)
  await expect.poll(async () => (await plays()).at(-1)).toBe(rise)
  const throughRise = await plays()
  const setHidden = (hidden: boolean) => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await setHidden(true)
  await expect(page.locator('.after-rise')).toBeAttached()
  await page.clock.fastForward(2_000)
  expect(await plays()).toEqual(throughRise)
  await setHidden(false)
  await expect(heading).toHaveAccessibleName('If you stood up, how do you feel?')
  await expect(heading).toHaveAccessibleDescription(/Sit back down safely and ask for help/i)
  await expect.poll(plays).toEqual([...throughRise, followUp])
  await page.clock.fastForward(15_000)
  expect(await plays()).toEqual([...throughRise, followUp])
})

test('the shell, both languages and all spoken cues survive an uncached camera offline', async ({ page, context }) => {
  await page.goto('/')
  const family = page.locator('#toggle-family')
  await family.click()
  await expect(page.getByText('Activities and audio saved')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Camera files saved')).toBeVisible({ timeout: 15_000 })
  await family.click()
  await page.getByRole('button', { name: 'Sound on' }).click()
  await page.getByRole('button', { name: 'മലയാളം' }).click()
  // Simulate eviction of the optional offline model without touching the core PWA.
  await context.setOffline(true)
  expect(await page.evaluate(() => caches.delete('steady-vision-v1'))).toBe(true)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ml-IN')
  await expect(page.locator('h1')).toHaveText('ഇപ്പോൾ എങ്ങനെയുണ്ട്?')
  await expect(page.getByRole('button', { name: 'ശബ്ദം ഓഫ്' })).toBeVisible()
  await page.locator('.mode-card.practice').click()
  // The teaching model is a core asset independent of camera inference.
  const header = await page.evaluate(async () => {
    const response = await fetch('/coach/head.glb')
    const bytes = await response.arrayBuffer()
    return new TextDecoder().decode(bytes.slice(0, 4))
  })
  expect(header).toBe('glTF')
  await reachPracticeSetup(page)
  await page.locator('.movement-option').last().click()
  await page.locator('main .action.primary').click()
  await expect(page.locator('h1')).toHaveText('അക്ഷരം വ്യക്തമായി കാണൂ')
  await page.locator('main .help-button').click()
  await expect(page.getByRole('link', { name: /112/ })).toHaveAttribute('href', 'tel:112')
  await page.locator('.unwell-view button.secondary').press('Enter')
  await page.locator('.mode-card.standing').click()
  await page.getByRole('button', { name: 'ഒന്നു നടക്കാൻ', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('നടത്തം')
  await page.locator('.seated-review .action.primary').click()
  await expect(page.getByRole('timer')).toBeVisible()
  await page.locator('main .action.secondary').click()
  await page.getByRole('button', { name: 'English' }).click()
  await family.click()
  await expect(page.getByText('Camera files unavailable offline')).toBeVisible()
  await expect(page.getByText('Activities and audio saved')).toBeVisible()
  const durations = await page.evaluate(async () => {
    const ctx = new AudioContext()
    const cues = ['home', 'prepare', 'focus', 'rest', 'slower', 'feet', 'settle',
      'steady', 'rise', 'complete', 'unwell', 'urgent', 'send', 'choose', 'water', 'medicine', 'restroom', 'walk',
      'guide', 'horizontal', 'vertical', 'clarity', 'seated', 'rising', 'afterRise',
      'welcomeSeat', 'targetCheck', 'watchTurn', 'watchNod', 'watchEnd', 'planFirst',
      'coachTurn', 'coachNod', 'otherTurn', 'otherNod', 'comfortablePace', 'restHead',
      'vorIntro', 'vorStop', 'vorCheck', 'standPurpose',
      'findCentre', 'smallTurn', 'smallNod', 'returnCentre', 'otherWay', 'bothWays',
      'pattern', 'gettingUp', 'rolling', 'unsure', 'quietRest',
      'shiftIntro', 'shiftExample', 'shiftCheck', 'shiftGuide', 'sunEyes', 'sunHead', 'leafEyes', 'leafHead', 'sunHigh', 'leafLow',
      'shiftReview', 'shiftCameraReview', 'shiftStop',
      'activitiesIntro', 'pickSkills', 'setReady', 'highLowExample', 'newLetter', 'newPictures',
      'seatedIntro', 'toesCue', 'heelsCue', 'handsCue', 'seatedReview', 'seatedEnd']
    const decoded: number[] = []
    for (const language of ['en-IN', 'ml-IN']) {
      for (const cue of cues) {
        const response = await fetch('/audio/' + language + '/' + cue + '.mp3')
        const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
        if (/^(sun|leaf)(Eyes|Head)$/.test(cue) && buffer.duration > 3.45) {
          throw new Error(language + '/' + cue + ' could overlap the next instruction')
        }
        decoded.push(buffer.duration)
      }
    }
    await ctx.close()
    return decoded
  })
  expect(durations).toHaveLength(154)
  expect(Math.min(...durations)).toBeGreaterThan(0.1)
})
