import { test as base, Page } from '@playwright/test';

// Seeded only by the disposable LocalEnvironment harness. Call after checking isolation.
export async function signInLocalAdmin(page: Page) {
  await page.getByLabel('Email', { exact: true }).fill('admin@local.test');
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

// The real local backend limits account-entry actions to ten per minute. Space
// workflows without changing that limit or automatically retrying any mutation.
export const test = base.extend<{ entryWindow: void }, { entryClock: { lastFinished: number } }>({
  entryClock: [async ({}, use) => { await use({ lastFinished: 0 }); }, { scope: 'worker' }],
  entryWindow: [async ({ entryClock }, use) => {
    const delay = Math.max(0, 61_000 - (Date.now() - entryClock.lastFinished));
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    await use(); entryClock.lastFinished = Date.now();
  }, { auto: true, timeout: 90_000 }]
});
export async function api<T>(page: Page, path: string, method = 'GET', body?: unknown, csrf?: string) {
  return page.evaluate(async ({ path, method, body, csrf }) => {
    const response = await fetch(path, { method, credentials: 'include',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(csrf ? { 'X-CSRF-TOKEN': csrf } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await response.text(); let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* CSRF rejection can return HTML. */ }
    return { status: response.status, data };
  }, { path, method, body, csrf }) as Promise<{ status: number; data: T }>;
}
