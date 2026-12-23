import { defineConfig } from '@playwright/test'

const baseURL = process.env.SCREENSHOT_BASE_URL ?? 'http://127.0.0.1:3200'
export default defineConfig({
  testDir: './scripts',
  testMatch: 'product-screenshots.spec.ts',
  timeout: 90_000,
  fullyParallel: true,
  workers: 3,
  use: {
    baseURL,
    viewport: { width: 1220, height: 790 },
    deviceScaleFactor: 2,
    contextOptions: { reducedMotion: 'reduce' },
    colorScheme: 'light',
    locale: 'en-GB',
  },
  webServer: process.env.SCREENSHOT_BASE_URL ? undefined : {
    command: process.env.SCREENSHOT_SKIP_BUILD ? 'node .next/standalone/server.js' : 'node scripts/run-e2e-server.mjs',
    env: { HOSTNAME: '127.0.0.1', PORT: '3200' },
    url: baseURL,
    timeout: 240_000,
  },
})
