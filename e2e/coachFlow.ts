import { expect, type Page } from '@playwright/test'

type CheckScreen = (page: Page, name: string) => Promise<void>

// Start on the activity menu, regardless of how practice was opened.
// Use deliberate keyboard choices, including the non-voice exercise confirmation.
export async function reachTargetCheck(page: Page, check?: CheckScreen) {
  await expect(page.locator('.activity-menu')).toBeVisible()
  await check?.(page, 'seated exercises')
  await page.locator('.single-guide').press('Enter')
  await expect(page.locator('.coach-welcome')).toBeVisible()
  await check?.(page, 'coach welcome')
  await page.locator('.coach-begin').press('Enter')
  await expect(page.locator('.coach-pattern')).toBeVisible()
  await check?.(page, 'past symptoms')
  await page.locator('.watch-example').press('Enter')
  await expect(page.locator('.coach-example')).toBeVisible()
  await check?.(page, 'watch-only example')
  await page.locator('.taught-exercise').press('Enter')
  await expect(page.locator('.coach-target')).toBeVisible()
  await check?.(page, 'target check')
}

export async function reachPracticeSetup(page: Page, check?: CheckScreen) {
  await reachTargetCheck(page, check)
  await page.locator('.target-clear').press('Enter')
  await expect(page.locator('.prepare')).toBeVisible()
}
