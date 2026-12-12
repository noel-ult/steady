import { expect, test, type Page } from '@playwright/test'
import { reachPracticeSetup } from './coachFlow'
import { cameraReadings } from './cameraReadings'

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } })

// Control capture separately from start(), as when a permission dialog is visible.
async function mockVoice(page: Page, pack = 'available') {
  await page.addInitScript(status => {
    let active: Recognition | undefined
    class Recognition {
      static async available(options: { processLocally: boolean }) {
        document.documentElement.dataset.pack = options.processLocally ? status : 'remote'
        return status
      }
      lang = ''
      private local = false
      get processLocally() { return this.local }
      set processLocally(value: boolean) { this.local = value }
      onaudiostart?: () => void
      onresult?: (event: unknown) => void
      start() {
        if (!this.local || active) throw new Error('Unexpected microphone request')
        active = this
        document.documentElement.dataset.recognizer = this.lang
      }
      abort() {
        active = undefined
        document.documentElement.dataset.recognizer = 'off'
      }
    }
    Object.assign(window, { SpeechRecognition: Recognition, webkitSpeechRecognition: undefined })
    window.addEventListener('test-capture', () => active?.onaudiostart?.())
    window.addEventListener('test-speech', event => {
      const transcript = (event as CustomEvent<string>).detail
      active?.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript } }] })
    })
  }, pack)
  await page.goto('/')
}

function speak(page: Page, text: string) {
  return page.evaluate(detail => window.dispatchEvent(new CustomEvent('test-speech', { detail })), text)
}

async function beginCapture(page: Page, lang: string) {
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', lang)
  await page.evaluate(() => window.dispatchEvent(new Event('test-capture')))
}

async function guardReleasedCamera(page: Page) {
  const state = await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.reopened = 'yes'
      throw new DOMException('Unexpected new camera request', 'NotAllowedError')
    }
    return (window as Window & { testVideo?: MediaStreamTrack }).testVideo?.readyState
  })
  expect(state).toBe('ended')
}

test('spoken Stop dismisses the sample report and releases the microphone on Home', async ({ page }) => {
  await mockVoice(page)
  await page.locator('.sound').press('Enter')
  await page.locator('#toggle-family').press('Enter')
  await page.getByRole('switch', { name: 'Local voice commands' }).press('Enter')
  await beginCapture(page, 'en-IN')
  await page.locator('.open-report').press('Enter')
  await expect(page.locator('#report-title')).toBeFocused()
  await speak(page, 'Stop')
  await expect(page.locator('.home-view h1')).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
  await expect(page.locator('#family, .session-report')).toHaveCount(0)
})

test.describe('voice in the gaze exercise', () => {
  for (const ml of [false, true]) {
    test('voice can watch and report blur but cannot confirm training or reopen the camera in ' +
      (ml ? 'Malayalam' : 'English'), async ({ page }) => {
      await page.clock.install()
      await cameraReadings(page, 'position')
      await mockVoice(page)
      await page.locator('.sound').click()
      if (ml) await page.locator('.language').click()
      await page.locator('#toggle-family').click()
      await page.locator('[aria-describedby="voice-detail"]').click()
      await beginCapture(page, ml ? 'ml-IN' : 'en-IN')
      await page.locator('#toggle-family').click()
      const say = (en: string, translated: string) => speak(page, ml ? translated : en)
      await say('Practice', 'പരിശീലനം')
      await say('Show me', 'കാണിക്കൂ')
      await expect(page.locator('.coach-example')).toBeVisible()
      await say('My therapist taught me this', 'തെറാപ്പിസ്റ്റ് എന്നെ പഠിപ്പിച്ചു')
      await say('Start', 'തുടങ്ങൂ')
      await say('Clear and comfortable', 'വ്യക്തമായി കണ്ടു, സുഖമാണ്')
      await expect(page.locator('.coach-example')).toBeVisible()
      await page.locator('.taught-exercise').press('Enter')
      await expect(page.locator('.coach-target')).toBeVisible()
      await say('Clear and comfortable', 'വ്യക്തമായി കണ്ടു, സുഖമാണ്')
      const camera = page.locator('.prepare .switch-row')
      await expect(camera).not.toBeChecked()
      await camera.press('Enter')
      await expect(page.locator('.mirror-portrait')).toBeVisible()
      await say('Side to side', 'ഇരുവശത്തേക്കും')
      await say('Start', 'തുടങ്ങൂ')
      await expect(page.locator('.practice-mesh .face-mesh')).toBeVisible()
      await page.clock.runFor(30_100)
      await expect(page.locator('.clarity-view')).toBeVisible()
      const confirm = page.locator('.clarity-view .primary')
      await expect(confirm).toHaveAccessibleDescription(ml ? /ക്യാമറയോടെ/ : /with the camera/)
      await guardReleasedCamera(page)
      await say('Clear and comfortable', 'വ്യക്തമായി കണ്ടു, സുഖമാണ്')
      await expect(page.locator('.practice-view .anchor-letter')).toBeVisible()
      await expect(page.locator('html')).not.toHaveAttribute('data-reopened')
      await expect(page.locator('.face-mesh')).toHaveCount(0)
      if (ml) {
        await page.clock.fastForward(30_100)
        await expect(confirm).toHaveAccessibleDescription('മുമ്പത്തെപ്പോലെ സുഖമാണോ? സുഖമാണെങ്കിൽ മാത്രം തുടരൂ.')
      }
      await say('X is blurry', 'അക്ഷരം മങ്ങി')
      await expect(page.locator('.finish .clear-count')).toHaveText('1')
      await expect(page.locator('.anchor-letter, .face-mesh, [role=timer]')).toHaveCount(0)
      await say('Stop', 'നിർത്തൂ')
      await expect(page.locator('.home-view')).toBeVisible()
      await expect(page.locator('header .voice')).toHaveCount(0)
    })
  }

  test('spoken resume continues the timer without reacquiring a released camera', async ({ page }) => {
    await page.clock.install()
    await cameraReadings(page, 'position')
    await mockVoice(page)
    await page.locator('.sound').click()
    await page.locator('#toggle-family').click()
    await page.getByRole('switch', { name: 'Local voice commands' }).click()
    await beginCapture(page, 'en-IN')
    await page.locator('#toggle-family').click()
    await speak(page, 'Practice')
    await reachPracticeSetup(page)
    await speak(page, 'Up and down')
    await page.locator('.prepare .switch-row').press('Enter')
    await expect(page.locator('.mirror-portrait')).toBeVisible()
    await speak(page, 'Start')
    await expect(page.locator('.practice-mesh .face-mesh')).toBeVisible()
    await speak(page, 'Pause')
    await expect(page.locator('h1')).toHaveText('Paused')
    await guardReleasedCamera(page)
    const timer = page.getByRole('timer')
    const paused = await timer.innerText()
    await speak(page, 'Resume')
    await expect(page.locator('.practice-view .anchor-letter')).toBeVisible()
    await page.clock.fastForward(2_100)
    await expect(timer).not.toHaveText(paused)
    await expect(page.locator('html')).not.toHaveAttribute('data-reopened')
    await expect(page.locator('.face-mesh')).toHaveCount(0)
    await speak(page, 'I feel dizzy')
    await expect(page.locator('.unwell-view')).toBeVisible()
  })
})

test('microphone waits for permission, stops for prompts and turns off on help', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockVoice(page)
  await page.locator('#toggle-family').click()
  const commands = page.getByRole('switch', { name: 'Local voice commands' })
  await expect(page.locator('html')).not.toHaveAttribute('data-pack')
  await commands.click()
  await expect(commands).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-pack', 'available')
  await page.locator('#toggle-family').click()
  await page.evaluate(() => document.fonts.ready)
  const mic = page.locator('header .voice')
  await expect(mic).toHaveAccessibleName(/Microphone on hold/)
  const position = await mic.boundingBox()
  await beginCapture(page, 'en-IN')
  await expect(mic).toHaveAccessibleName(/Listening/)
  expect(await mic.boundingBox()).toEqual(position)
  await speak(page, 'Practice')
  await expect(page.locator('.coach-welcome')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
  await expect(mic).toHaveAccessibleName(/Microphone on hold/)
  await page.locator('.sound').click()
  await beginCapture(page, 'en-IN')
  await expect(mic).toHaveAccessibleName(/Listening/)
  await speak(page, 'Start')
  await expect(page.locator('.coach-welcome')).toBeVisible()
  await reachPracticeSetup(page)
  await expect(page.locator('h1')).toHaveText('Keep the X clear')
  await speak(page, 'Start')
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled()
  await speak(page, 'Side to side')
  await speak(page, 'Start')
  await expect(page.locator('.anchor-letter')).toBeVisible()
  await speak(page, 'Up and down')
  await expect(page.locator('.motion-axis p')).toContainText(/one side and back/i)
  await speak(page, 'I feel dizzy')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(mic).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
})

for (const path of ['advice', 'example'] as const) {
  test('guided ' + path + ' can end by voice but a voice cannot confirm exercise training', async ({ page }) => {
    await mockVoice(page)
    await page.locator('.sound').click()
    await page.locator('#toggle-family').click()
    await page.getByRole('switch', {name:'Local voice commands'}).click()
    await page.locator('#toggle-family').click()
    await beginCapture(page, 'en-IN')
    await speak(page, 'Practice')
    await speak(page, 'I’m seated and well')
    await expect(page.locator('.coach-pattern')).toBeVisible()
    await speak(page, 'Other or unsure')
    await expect(page.locator('.coach-advice')).toBeVisible()
    if (path === 'example') {
      await speak(page, 'Watch a 3D example')
      await expect(page.locator('.coach-example')).toBeVisible()
      await speak(page, 'Pause example')
      await expect(page.locator('.control-example')).toHaveText('Resume example')
      await speak(page, 'Resume example')
      await expect(page.locator('.control-example')).toHaveText('Pause example')
      for (const phrase of ['My therapist taught me this', 'Start', 'Clear and comfortable', 'Side to side']) {
        await speak(page, phrase)
        await expect(page.locator('.coach-example')).toBeVisible()
      }
      await speak(page, 'Finish here')
      await expect(page.locator('.coach-finish')).toBeVisible()
    }
    await speak(page, 'Done')
    await expect(page.locator('.home-view')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-recognizer','off')
  })
}

test('muting prompts keeps the mic optional and a tap cancels a pending start', async ({ page }) => {
  await mockVoice(page)
  await page.locator('#toggle-family').click()
  const commands = page.getByRole('switch', { name: 'Local voice commands' })
  await commands.click()
  await page.locator('.sound').click()
  await expect(commands).toBeChecked()
  await page.getByRole('button', { name: 'Microphone on hold. Turn off voice commands' }).click()
  await expect(commands).not.toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
  await speak(page, 'Practice')
  await expect(page.locator('.home-view')).toBeVisible()
})

test('Malayalam commands can open preparation and help but cannot confirm standing or call', async ({ page }) => {
  await page.clock.install()
  await mockVoice(page)
  await page.locator('.sound').click()
  await page.locator('.language').click()
  await page.locator('#toggle-family').click()
  await page.locator('[aria-describedby="voice-detail"]').click()
  await beginCapture(page, 'ml-IN')
  await speak(page, 'എഴുന്നേൽക്കണം')
  await expect(page.locator('.stand-view')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveCount(0)
  await speak(page, 'ശുചിമുറി')
  await expect(page.locator('h1')).toHaveText('ശുചിമുറി')
  await speak(page, 'മരുന്ന്')
  await expect(page.locator('h1')).toHaveText('ശുചിമുറി')
  await speak(page, 'എനിക്ക് സുഖമാണ്')
  await page.clock.fastForward(31_000)
  await expect(page.getByRole('timer')).toHaveCount(0)
  await page.getByRole('button', { name: 'എനിക്ക് സുഖമാണ്', exact: true }).click()
  await page.clock.fastForward(31_000)
  const confirmation = page.getByRole('button', { name: 'എനിക്ക് ബാലൻസ് ഉണ്ട്' })
  await expect(confirmation).toBeVisible()
  await speak(page, 'എനിക്ക് ബാലൻസ് ഉണ്ട്')
  await speak(page, 'call 112')
  await expect(confirmation).toBeVisible()
  await speak(page, 'തല ചുറ്റുന്നു')
  await expect(page.locator('a[href="tel:112"]')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
})

test('voice can choose a walk from Home without authorizing a rise', async ({ page }) => {
  await page.clock.install()
  await mockVoice(page)
  await page.locator('.sound').click()
  await page.locator('#toggle-family').click()
  await page.getByRole('switch', { name: 'Local voice commands' }).click()
  await beginCapture(page, 'en-IN')
  await speak(page, 'Just roaming around')
  await expect(page.locator('h1')).toHaveText('A walk')
  await expect(page.locator('#intention-cue')).toContainText('Stay seated')
  await expect(page.locator('#family')).toHaveCount(0)
  await speak(page, 'I feel well')
  await speak(page, 'I feel steady')
  await page.clock.fastForward(31_000)
  await expect(page.getByRole('timer')).toHaveCount(0)
  await page.getByRole('button', { name: 'I feel well', exact: true }).click()
  await page.clock.fastForward(31_000)
  await speak(page, 'Walk around')
  await speak(page, 'I feel steady')
  await expect(page.getByRole('button', { name: 'I feel steady', exact: true })).toBeVisible()
  await speak(page, 'I feel dizzy')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.intention-title')).toHaveCount(0)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/walk|roam/i)
})

async function reachSpokenCheckIn(page: Page) {
  await page.clock.install()
  await mockVoice(page)
  await page.locator('.sound').click()
  await page.locator('#toggle-family').click()
  await page.getByRole('switch', { name: 'Local voice commands' }).click()
  await beginCapture(page, 'en-IN')
  await speak(page, 'Water')
  await page.getByRole('button', { name: 'I feel well', exact: true }).click()
  await page.clock.fastForward(30_100)
  await speak(page, 'Done')
  await page.getByRole('button', { name: 'I feel steady', exact: true }).click()
  await page.clock.fastForward(14_100)
  await expect(page.locator('.after-rise')).toBeVisible()
  await expect(page.locator('.after-rise')).toContainText('Say “Done”')
}

test('after rising the user can ask for help without reaching for the screen', async ({ page }) => {
  await reachSpokenCheckIn(page)
  await speak(page, 'I feel unsteady')
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
})

test('silence ends voice capture without marking the standing guide complete', async ({ page }) => {
  await reachSpokenCheckIn(page)
  await page.clock.fastForward(30_100)
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', 'off')
  await speak(page, 'Done')
  await expect(page.locator('.after-rise')).toBeVisible()
  await expect(page.locator('.after-rise')).not.toContainText('Say “Done”')
  await expect(page.locator('main .help-button')).toBeVisible()
})

test('missing speech packs leave touch controls available without starting capture', async ({ page }) => {
  await mockVoice(page, 'downloadable')
  await page.locator('#toggle-family').click()
  const commands = page.getByRole('switch', { name: 'Local voice commands' })
  await commands.click()
  await expect(page.locator('#voice-detail')).toContainText('unavailable')
  await expect(commands).not.toBeChecked()
  await expect(page.locator('html')).not.toHaveAttribute('data-recognizer')
  await page.locator('#toggle-family').click()
  await page.locator('.mode-card.practice').click()
  await expect(page.locator('.notice')).toHaveCount(0)
  await reachPracticeSetup(page)
  await expect(page.locator('.notice')).toHaveCount(0)
})
