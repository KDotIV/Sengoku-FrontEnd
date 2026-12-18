import { defineConfig } from '@playwright/test';

const browser = process.env['WATCH_GUIDE_BROWSER'];
const browserName = browser === 'firefox' || browser === 'webkit' ? browser : 'chromium';

// Preview and connected guide with intercepted catalogue, guide and player requests.
export default defineConfig({
  testDir: './e2e/watch-guide', outputDir: 'test-results/watch-guide', timeout: 40_000,
  expect: { timeout: 10_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4282', browserName,
    channel: browserName === 'chromium' ? 'chrome' : undefined, headless: true,
    trace: 'off', viewport: { width: 1440, height: 1000 } },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --host 127.0.0.1 --port 4282 --ssl=false`,
    url: 'http://127.0.0.1:4282', reuseExistingServer: false, timeout: 120_000
  }
});
