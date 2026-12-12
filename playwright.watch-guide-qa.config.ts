import { defineConfig } from '@playwright/test';

const browser = process.env['WATCH_GUIDE_BROWSER'];

// Opt-in browser check. The frontend's dev proxy permits only public Junes GETs.
export default defineConfig({
  testDir: './e2e/qa', testMatch: 'watch-guide-*.spec.ts', outputDir: 'test-results/watch-guide-qa',
  timeout: 60_000, expect: { timeout: 15_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'https://localhost:4284', ignoreHTTPSErrors: true,
    browserName: browser === 'firefox' ? 'firefox' : 'chromium',
    channel: browser === 'firefox' ? undefined : browser === 'msedge' ? 'msedge' : 'chrome', headless: true,
    trace: 'off', viewport: { width: 1440, height: 1000 } },
  webServer: {
    command: `"${process.execPath}" node_modules/@angular/cli/bin/ng.js serve --configuration development --host localhost --port 4284 --ssl=true`,
    url: 'https://localhost:4284', ignoreHTTPSErrors: true, reuseExistingServer: false, timeout: 120_000
  }
});
