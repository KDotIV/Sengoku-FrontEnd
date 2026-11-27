import { defineConfig } from '@playwright/test';

// Deliberately fixed to loopback. These tests create/delete synthetic data and
// use the backend's local-only Discord stub; never run them against QA.
export default defineConfig({
  testDir: './e2e/local',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'https://localhost:4200',
    channel: 'chrome',
    headless: true,
    actionTimeout: 15_000,
    // Applies only to this local browser context, not the OS or production.
    ignoreHTTPSErrors: true,
    trace: 'off'
  },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development`,
    url: 'https://localhost:4200',
    ignoreHTTPSErrors: true,
    reuseExistingServer: process.env['PLAYWRIGHT_REUSE_SERVER'] === '1',
    timeout: 120_000
  }
});
