import { defineConfig } from '@playwright/test';

// Synthetic presentation contracts only. All API requests are intercepted;
// this frontend server neither starts nor relies on a Provider environment.
export default defineConfig({
  testDir: './e2e/standings', outputDir: 'test-results/standings', timeout: 40_000,
  expect: { timeout: 10_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4282', channel: 'chrome', headless: true,
    trace: 'off', viewport: { width: 1440, height: 1000 }, timezoneId: 'America/Los_Angeles' },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --host 127.0.0.1 --port 4282 --ssl=false`,
    url: 'http://127.0.0.1:4282', reuseExistingServer: process.env['PLAYWRIGHT_REUSE_SERVER'] === '1', timeout: 120_000
  }
});
