import { defineConfig } from '@playwright/test';

// Synthetic browser contracts only. Every API request is intercepted; no backend is started.
export default defineConfig({
  testDir: './e2e/feeds', outputDir: 'test-results/feeds', timeout: 40_000,
  expect: { timeout: 10_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4280', channel: 'chrome', headless: true, trace: 'off',
    viewport: { width: 1440, height: 1000 } },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --host 127.0.0.1 --port 4280 --ssl=false`,
    url: 'http://127.0.0.1:4280', reuseExistingServer: false, timeout: 120_000
  }
});
