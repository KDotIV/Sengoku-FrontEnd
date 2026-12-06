import { defineConfig } from '@playwright/test';

// UI acceptance uses synthetic HTTP contracts on loopback; no backend or real Start.gg traffic.
export default defineConfig({
  testDir: './e2e/bracket', timeout: 40_000, expect: { timeout: 10_000 },
  workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4275', channel: 'chrome', headless: true, trace: 'off' },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --host 127.0.0.1 --port 4275 --ssl=false`,
    url: 'http://127.0.0.1:4275', reuseExistingServer: false, timeout: 120_000
  }
});
