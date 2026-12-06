import { defineConfig } from '@playwright/test';

// Dedicated local UI process: never takes over an existing developer server.
export default defineConfig({
  testDir: './e2e/local', testMatch: 'live-startgg.spec.ts', outputDir: 'test-results/live-startgg',
  timeout: 240_000, expect: { timeout: 15_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'https://localhost:4201', channel: 'chrome', headless: true,
    ignoreHTTPSErrors: true, actionTimeout: 20_000, trace: 'off' },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --port 4201`,
    url: 'https://localhost:4201', ignoreHTTPSErrors: true, reuseExistingServer: false, timeout: 120_000
  }
});
