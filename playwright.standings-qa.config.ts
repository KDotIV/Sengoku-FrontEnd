import { defineConfig } from '@playwright/test';

// Explicit public QA-read acceptance of the new frontend. The dedicated proxy
// rejects writes/other endpoints and strips credentials. No backend is started.
export default defineConfig({
  testDir: './e2e/qa', testMatch: 'league-standings-read.spec.ts',
  outputDir: 'test-results/standings-qa', timeout: 90_000,
  expect: { timeout: 15_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4283', channel: 'chrome', headless: true,
    trace: 'off', viewport: { width: 1440, height: 1000 }, timezoneId: 'America/New_York' },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --host 127.0.0.1 --port 4283 --ssl=false --proxy-config proxy.standings-qa.cjs`,
    url: 'http://127.0.0.1:4283', reuseExistingServer: false, timeout: 120_000
  }
});
