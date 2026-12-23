import { defineConfig, devices } from '@playwright/test';

// Answers what the site's own server asks: tests/client/e2e/fixtures/siteApi.mjs.
const SITE_API_PORT = '3399';
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3300';

export default defineConfig({
  testDir: '../tests/client/e2e',
  outputDir: '../.playwright-results',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
    channel: 'chrome',
  },
  webServer: [{
    command: 'node ../tests/client/e2e/fixtures/siteApi.mjs',
    env: { PORT: SITE_API_PORT },
    port: Number(SITE_API_PORT),
    reuseExistingServer: !process.env.CI,
  }, {
    // CI has already built the client, so it tests what would be deployed.
    command: process.env.CI ? 'npm run start' : 'npm run dev',
    env: { API_PROXY_TARGET: `http://127.0.0.1:${SITE_API_PORT}` },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  }],
});
