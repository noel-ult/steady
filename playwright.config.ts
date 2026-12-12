import { defineConfig } from '@playwright/test'

const target = process.env.STEADY_URL
const local = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  // The offline clip and virtual camera both run real-time CPU inference.
  // Do not make the two models compete for the same cores on a hosted runner.
  workers: process.env.CI ? 1 : 2,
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
