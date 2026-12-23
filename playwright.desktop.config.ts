import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e/desktop',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  failOnFlakyTests: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['html', { open: 'never' }], ['list'], ['junit', { outputFile: 'reports/desktop.xml' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
