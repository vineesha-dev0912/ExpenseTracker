import { defineConfig } from '@playwright/test';

/**
 * The tests drive a stack that is already running (API + database + frontend).
 *
 *   E2E_BASE_URL   where the frontend is served        (default http://localhost:4200)
 *   E2E_CHANNEL    "chrome" or "msedge" to use the browser installed on this machine
 *                  instead of the one Playwright downloads with `npx playwright install chromium`
 *
 * Every test registers its own user, so the tests never depend on each other or on existing data.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4200',
    channel: process.env.E2E_CHANNEL || undefined,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
