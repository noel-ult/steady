import { defineConfig } from '@playwright/test'

const target = process.env.STEADY_URL
const local = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  workers: 2,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: target || local,
    channel: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: target ? undefined : {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: local,
    reuseExistingServer: false,
  },
})
