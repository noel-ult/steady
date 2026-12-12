import { test, expect, type Page } from '@playwright/test'
import { reachPracticeSetup, reachTargetCheck } from './coachFlow'

async function hideAndReturn(page: Page) {
  for (const hidden of [true, false]) {
    await page.evaluate(value => {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      sessionStorage.setItem('test-stream-requested', 'yes')
      throw new DOMException('Unexpected capture', 'NotAllowedError')
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Sound on' }).click()
  await page.evaluate(() => document.fonts.ready)
})

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => sessionStorage.getItem('test-stream-requested'))).toBeNull()
})

test('seated practice waits for comfort after each round and excludes pauses from the two minutes', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const title = page.locator('h1')
  const timer = page.getByRole('timer')
  await page.getByRole('button', { name: /feeling okay/ }).click()
  await expect(title).toBeFocused()
  await reachPracticeSetup(page)
  await expect(title).toBeFocused()
  await expect(page.getByRole('switch', { name: 'Camera guidance' })).not.toBeChecked()
  await expect(button('Start')).toBeDisabled()
  await button('Side to side').click()
  await button('Start').click()
  await expect(timer).toHaveText('02:00')
  await expect(title).toHaveText('Keep the X clear')
  await expect(page.locator('.motion-axis p')).toContainText(/one side and back/i)
  const anchor = page.locator('.anchor-letter')
  const targetPixels = () => anchor.evaluate(e => {
    const { x, y, width, height } = e.getBoundingClientRect()
    return [x, y, width, height].map(Math.round)
  })
  const position = await targetPixels()
  await page.locator('#toggle-family').click()
  await expect(page.locator('.readings')).toContainText('Timer only')
  expect(await targetPixels()).toEqual(position)
  await page.locator('#toggle-family').click()
  await page.clock.fastForward(20_100)
  await expect(title).toHaveText('Relax and rest')
  await expect(anchor).toHaveCount(0)
  await button('Pause').click()
  const remaining = await timer.innerText()
  await page.clock.fastForward(60_000)
  await expect(timer).toHaveText(remaining)
  await button('Resume').click()
  await page.clock.fastForward(10_000)
  const confirm = button('Clear and comfortable')
  await expect(confirm).toBeVisible()
  await expect(anchor).toHaveCount(0)
  await page.clock.fastForward(120_000)
  await expect(confirm).toBeVisible()
  await confirm.click()
  await expect(title).toHaveText('Keep the X clear')
  expect(await targetPixels()).toEqual(position)
  await hideAndReturn(page)
  await expect(title).toHaveText('Paused')
  await page.clock.fastForward(120_000)
  await expect(title).toHaveText('Paused')
  await button('Resume').click()
  for (let round = 2; round <= 4; round++) {
    await expect(title).toHaveText('Keep the X clear')
    // Even a delayed or throttled timer must stop at the next question.
    await page.clock.fastForward(90_000)
    await expect(confirm).toBeVisible()
    await expect(confirm).toHaveAccessibleDescription('Do you feel as well as before? ' + (round === 4
      ? 'Last round. Your answer ends the session.' : 'Only continue if you feel comfortable.'))
    await expect(anchor).toHaveCount(0)
    await confirm.click()
  }
  await expect(title).toHaveText('All done')
  await expect(page.locator('.practice-summary dd')).toHaveText(['02:00', '4'])
  await button('Done').click()
  await page.locator('#toggle-family').click()
  await expect(page.locator('aside')).toContainText('02:00')
  await expect(page.locator('aside')).toContainText('Completed')
  await page.reload()
  await page.locator('#toggle-family').click()
  await expect(page.locator('aside')).toContainText('No sessions yet.')
})

test('ending at the clarity check does not start another round or record a completion', async ({ page }) => {
  await page.locator('.mode-card.practice').click()
  await reachPracticeSetup(page)
  await page.getByRole('button', { name: 'Up and down', exact: true }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.locator('.motion-axis p')).toContainText(/nod down and back/i)
  await page.clock.fastForward(30_100)
  await page.getByRole('button', { name: 'Stop and rest' }).click()
  await page.clock.fastForward(120_000)
  await expect(page.locator('h1')).toHaveText('Rest now')
  await expect(page.locator('.practice-summary dd')).toHaveText(['00:30', '0'])
  await expect(page.locator('.anchor-letter, [role=timer], .clarity-view')).toHaveCount(0)
  await page.locator('#toggle-family').click()
  await expect(page.locator('aside')).toContainText('Stopped')
  await expect(page.locator('aside')).toContainText('00:30')
  await expect(page.locator('aside')).not.toContainText('Completed')
})

test('Help interrupts the clarity question and cancels all future rounds', async ({ page }) => {
  await page.locator('.mode-card.practice').click()
  await reachPracticeSetup(page)
  await page.getByRole('button', { name: 'Side to side' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await page.clock.fastForward(30_100)
  await page.locator('.clarity-view .help-button').click()
  await page.clock.fastForward(120_000)
  await expect(page.locator('.unwell-view')).toBeVisible()
  await expect(page.locator('.anchor-letter, [role=timer], .clarity-view')).toHaveCount(0)
})

for (const language of ['en', 'ml']) {
  for (const size of [16, 32]) {
    test('standing requires confirmation and keeps exits in place at 320px, ' + language + ' ' + size, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 })
      const client = await page.context().newCDPSession(page)
      await client.send('Page.setFontSizes', { fontSizes: { standard: size } })
      if (language === 'ml') await page.locator('.language').click()
      await page.locator('.mode-card.standing').click()
      await expect(page.getByRole('timer')).toHaveCount(0)
      // With large text the centre of Water can overlap the previous card.
      await page.getByRole('button', { name: language === 'en' ? 'Water' : 'വെള്ളം' }).click({ position: { x: 38, y: 24 } })
      await expect(page.locator('.seated-review [role=switch]')).not.toBeChecked()
      await page.clock.fastForward(60_000)
      await expect(page.getByRole('timer')).toHaveCount(0)
      await page.getByRole('button', { name: language === 'en' ? 'I feel well' : 'എനിക്ക് സുഖമാണ്', exact: true }).click()
      await expect(page.getByRole('timer')).toContainText('30')
      await expect(page.locator('h1')).toHaveText(language === 'en' ? 'Water' : 'വെള്ളം')
      await page.evaluate(() => document.fonts.ready)
      const choice = page.locator('.standing-choice button')
      const exits = page.locator('.action-stack button:not(.primary)')
      const rects = () => exits.evaluateAll(elements => elements.map(e => {
        const rect = e.getBoundingClientRect()
        return [rect.top + scrollY, rect.height, rect.x, rect.width]
      }))
      const original = await rects()
      expect(original).toHaveLength(2)
      await page.clock.fastForward(15_100)
      await expect(page.locator('.stand-copy p')).toContainText(language === 'en' ? 'Rest your feet' : 'പാദങ്ങൾ തറയിൽ')
      await page.clock.fastForward(13_000)
      await expect(choice).toHaveCount(0)
      expect(await rects()).toEqual(original)
      await page.clock.fastForward(2_100)
      await expect(choice).toHaveText(language === 'en' ? 'I feel steady' : 'എനിക്ക് ബാലൻസ് ഉണ്ട്')
      await expect(page.getByRole('timer')).toHaveCount(0)
      expect(await rects()).toEqual(original)
      await page.clock.fastForward(60_000)
      await expect(choice).toBeVisible()
      await expect(page.locator('h1')).toHaveText(language === 'en' ? 'Water' : 'വെള്ളം')
      await choice.click()
      await expect(page.locator('h1')).toContainText(language === 'en' ? 'Rise slowly.' : 'പതുക്കെ എഴുന്നേൽക്കൂ.')
      await hideAndReturn(page)
      await expect(page.locator('.after-rise')).toBeVisible()
      await expect(choice).toHaveCount(0)
      await expect(page.locator('main')).not.toContainText(language === 'en' ? 'Rise slowly.' : 'പതുക്കെ എഴുന്നേൽക്കൂ.')
      await page.locator('.after-rise .action.secondary').click()
      await expect(page.locator('.mode-card')).toHaveCount(3)
    })
  }
}

test('a walk needs no destination and stays selected through language change and readiness', async ({ page }) => {
  await page.getByRole('button', { name: /Check before and after standing/ }).click()
  await page.getByRole('button', { name: 'Walk around', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('A walk')
  // The two button centres can be within the cross-screen double-tap guard.
  // Pick a distinct location for a deliberate second action.
  await page.getByRole('button', { name: 'I feel well', exact: true }).click({ position: { x: 40, y: 25 } })
  await expect(page.getByRole('timer')).toContainText('30')
  await page.clock.fastForward(16_000)
  await page.locator('.language').click()
  await expect(page.locator('h1')).toHaveText('നടത്തം')
  await expect(page.locator('#intention-cue')).toContainText('പാദങ്ങൾ തറയിൽ')
  await page.clock.fastForward(15_000)
  await expect(page.getByRole('timer')).toHaveCount(0)
  await expect(page.locator('h1')).toHaveText('നടത്തം')
  await page.locator('.language').click()
  await page.getByRole('button', { name: 'I feel steady', exact: true }).click()
  await expect(page.locator('h1')).toContainText('Rise slowly.')
  await expect(page.locator('.intention-title')).toHaveText('A walk')
  await page.clock.fastForward(14_100)
  await expect(page.locator('.after-rise')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveCount(0)
  await page.clock.fastForward(120_000)
  await page.getByRole('button', { name: 'I feel okay', exact: true }).click()
  await expect(page.locator('.home-view')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/walk|നടത്തം/i)
})

test('a press held on Stop across the rise transition cannot answer the follow-up', async ({ page }) => {
  await page.locator('.mode-card.standing').click()
  await page.getByRole('button', { name: 'Water' }).click()
  await page.getByRole('button', { name: 'I feel well', exact: true }).click()
  await page.clock.fastForward(30_100)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1_000)))
  await page.getByRole('button', { name: 'I feel steady', exact: true }).click()
  await page.clock.fastForward(13_750)
  const stop = page.getByRole('button', { name: 'Stop', exact: true })
  const box = (await stop.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.clock.fastForward(500)
  const followUp = page.locator('.after-rise')
  await expect(followUp).toBeVisible()
  await page.mouse.up()
  await expect(followUp.getByRole('button', { name: 'I feel okay', exact: true })).toBeVisible()
})

for (const stage of ['seated', 'pause', 'readiness', 'rise', 'follow-up']) {
  test('Help interrupts ' + stage + ', survives reload and never resumes the routine', async ({ page }) => {
    await page.locator('.mode-card.standing').click()
    await page.getByRole('button', { name: 'Medicine' }).click()
    await expect(page.locator('h1')).toHaveText('Medicine')
    if (stage !== 'seated') {
      await page.locator('.seated-review .action.primary').click()
      await page.clock.fastForward(stage === 'pause' ? 14_000 : 30_100)
      if (stage === 'pause') await expect(page.getByRole('timer')).toBeVisible()
      else await expect(page.getByRole('button', { name: 'I feel steady' })).toBeVisible()
      if (stage === 'rise' || stage === 'follow-up') {
        await page.getByRole('button', { name: 'I feel steady' }).click()
        if (stage === 'rise') await expect(page.locator('h1')).toContainText('Rise slowly.')
        else {
          await page.clock.fastForward(14_100)
          await expect(page.locator('.after-rise')).toBeVisible()
        }
      }
    }
    await page.locator('main .help-button').click()
    await expect(page.locator('h1')).toHaveText('Sit or lie down safely.')
    await expect(page.getByRole('link', { name: 'Call 112 now' })).toHaveAttribute('href', 'tel:112')
    await expect(page.locator('main')).toContainText('Ask someone nearby for help.')
    await expect(page.locator('aside, #toggle-family, .stand-view, .anchor-letter, [role=timer]')).toHaveCount(0)
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/medicine/i)
    await page.clock.fastForward(40_000)
    await page.reload()
    await expect(page.locator('.unwell-view .horizon')).toBeVisible()
    await page.getByRole('button', { name: 'Home' }).click()
    await expect(page.locator('.mode-card')).toHaveCount(3)
  })
}

test('sample telemetry shows both pacing decisions and never records a real session', async ({ page }) => {
  await page.locator('#toggle-family').click()
  const panel = page.locator('aside')
  await expect(panel.getByRole('switch', { name: 'Demo coaching' })).not.toBeChecked()
  await panel.getByRole('button', { name: 'Replay sample' }).click()
  await expect(panel).toContainText('Simulated data')
  await page.clock.fastForward(2_800)
  await expect(panel.locator('.readings dd')).toContainText(['45 °/s', 'Slower'])
  await page.clock.fastForward(6_000)
  await expect(panel.locator('.readings dd')).toContainText(['Early rest', 'Rest'])
  await panel.getByRole('button', { name: 'End sample' }).click()
  await expect(panel).toContainText('No sessions yet.')
  await expect(panel.locator('.speed-reading')).toHaveText('—')
  await expect(panel.getByRole('switch', { name: 'Demo coaching' })).not.toBeChecked()
})

for (const [choice, destination] of [
  ['Seated exercises', '.activity-menu'],
  ['Repeat one exercise', '.coach-welcome'],
  ['target confirmation', '.prepare'],
  ['Medicine', '.seated-review'],
  ['Walk around', '.seated-review'],
] as const) {
  test('repeating a tap on ' + choice + ' cannot enable the camera or answer a check-in', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('.sound').click()
    if (destination === '.prepare' || destination === '.coach-welcome') {
      await page.locator('.mode-card.practice').press('Enter')
      if (destination === '.prepare') await reachTargetCheck(page)
    } else if (destination === '.seated-review') await page.locator('.mode-card.standing').press('Enter')
    // At this size the new camera or confirmation button can appear under the
    // finger. Send two real clicks to one point, even after React replaces the card.
    const button = destination === '.prepare' ? page.locator('.target-clear') : page.getByRole('button', { name: choice })
    await button.scrollIntoViewIfNeeded()
    const box = (await button.boundingBox())!
    const tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await tap()
    const review = page.locator(destination)
    await expect(review).toBeVisible()
    await page.clock.fastForward(120)
    await tap()
    await expect(review).toBeVisible()
    if (destination === '.activity-menu') await expect(review.getByRole('switch')).toHaveCount(0)
    else await expect(review.getByRole('switch')).not.toBeChecked()
    await expect(page.getByRole('timer')).toHaveCount(0)
    // Keyboard and assistive activation must still reach Help immediately.
    await review.locator('.help-button').press('Enter')
    await expect(page.locator('.unwell-view')).toBeVisible()
  })
}

test('a double tap on Resume near the end of the buffer cannot indicate readiness', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.locator('.mode-card.standing').click()
  await page.getByRole('button', { name: 'Restroom' }).click()
  await page.locator('.seated-review .action.primary').click()
  await page.clock.fastForward(29_300)
  await hideAndReturn(page)
  const resume = page.getByRole('button', { name: 'Resume' })
  const box = (await resume.boundingBox())!
  await resume.click()
  await page.clock.fastForward(900)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('h1')).toHaveText('Restroom')
  await expect(page.getByRole('button', { name: 'I feel steady' })).toBeVisible()
})

test('daily totals survive reload, exclude intentions and clear separately from preferences', async ({ page }) => {
  await page.locator('.mode-card.practice').click()
  await reachPracticeSetup(page)
  await page.locator('.movement-option').first().click()
  await page.locator('main .primary').click()
  await page.clock.fastForward(26_000)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.locator('.mode-card.standing').click()
  await page.getByRole('button', { name: 'Medicine' }).click()
  await page.locator('.seated-review .action.primary').click()
  await page.clock.fastForward(32_000)
  await page.getByRole('button', { name: 'Stay seated' }).click()
  await page.reload()
  await page.locator('#toggle-family').click()
  const log = page.locator('.practice-log')
  await expect(log.locator('dd')).toHaveText(['1', '00:26', '00:00', '0'])
  const stored = await page.evaluate(() => localStorage.getItem('steady:journal:v1'))
  expect(stored).not.toMatch(/intention|medicine|contact|yaw|pitch|mesh|landmark/i)
  await log.getByRole('button', { name: 'Clear history and baseline' }).click()
  await log.getByRole('button', { name: 'Cancel' }).click()
  await expect(log.locator('.day-record')).toHaveCount(1)
  await log.getByRole('button', { name: 'Clear history and baseline' }).click()
  await log.getByRole('button', { name: /Clear these seven days/ }).click()
  await expect(log.locator('.day-record')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('steady:journal:v1'))).toBeNull()
  expect(await page.evaluate(() => localStorage.getItem('steady:sound'))).toBe('false')
})
