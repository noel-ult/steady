import { expect, type Page } from '@playwright/test'

// Control capture separately from start(), as when a permission dialog is visible.
export async function installVoiceStub(page: Page, pack = 'available') {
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
}

export async function mockVoice(page: Page, pack = 'available') {
  await installVoiceStub(page, pack)
  await page.goto('/')
}

export function speak(page: Page, text: string) {
  return page.evaluate(detail => window.dispatchEvent(new CustomEvent('test-speech', { detail })), text)
}

export async function beginCapture(page: Page, lang: string) {
  await expect(page.locator('html')).toHaveAttribute('data-recognizer', lang)
  await page.evaluate(() => window.dispatchEvent(new Event('test-capture')))
}
