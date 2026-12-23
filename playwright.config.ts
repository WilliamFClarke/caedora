import { defineConfig, devices } from '@playwright/test'

const port = process.env.PLAYWRIGHT_PORT ?? '3100'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  outputDir: 'test-results/web',
  testDir: './e2e',
  testIgnore: ['**/desktop/**'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry so a flake still shows up as "flaky" in the report rather than
  // being hidden, while not failing the run outright.
  failOnFlakyTests: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Each test gets its own browser context and IndexedDB, so tests are safe to
  // run side by side. GitHub's Linux runners have four cores.
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI
    ? [['github'], ['list'], ['junit', { outputFile: 'reports/web.xml' }], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Next normalizes loopback redirect URLs to localhost. Keep the cookie origin identical.
    { name: 'api', testDir: './tests/api', use: { baseURL: `http://localhost:${port}` } },
    {
      name: 'mobile-webkit',
      testMatch: /(?:mobile-workspace|dashboard-mobile|visual-polish)\.spec\.ts$/,
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL },
    },
  ],
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : {
        command: 'node scripts/run-e2e-server.mjs',
        env: {
          GITHUB_APP_CLIENT_ID: 'playwright-client',
          GITHUB_APP_SLUG: 'playwright-app',
          HOSTNAME: '127.0.0.1',
          PORT: port,
        },
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120 * 1000,
      },
})
