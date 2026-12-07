import { defineConfig } from '@playwright/test';

// Requires an already-running local frontend with its API proxy pointed at QA.
// This suite only reads an existing public watch; it never registers, generates,
// refreshes, injects faults, starts backend services or supplies mocked responses.
export default defineConfig({
  testDir: './e2e/qa', testMatch: 'bracket-shared.spec.ts', outputDir: 'test-results/qa-read',
  timeout: 90_000, expect: { timeout: 15_000 }, workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'https://localhost:4201', channel: 'chrome', headless: true,
    ignoreHTTPSErrors: true, trace: 'off', viewport: { width: 1440, height: 1000 } }
});
