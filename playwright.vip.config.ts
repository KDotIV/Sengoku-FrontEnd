import { defineConfig } from '@playwright/test';

// Synthetic contracts only: intercept all API traffic and never start a backend.
export default defineConfig({
  testDir: './e2e/vip', outputDir: 'test-results/vip', timeout: 40_000,
  expect: { timeout: 10_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4281', channel: 'chrome', headless: true,
    trace: 'off', viewport: { width: 1440, height: 1000 } },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --host 127.0.0.1 --port 4281 --ssl=false`,
    url: 'http://127.0.0.1:4281', reuseExistingServer: false, timeout: 120_000
  }
});
