import { expect, Page, Response } from '@playwright/test';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { api, signInLocalAdmin } from './test-support';
import { test } from './tv-correction-viewers';
import type {
  OperatorGame, OperatorReceipt, OperatorStatus, SchedulePreview
} from '../../src/app/services/tv-operations.models';

const origin = 'https://localhost:4200';
const admin = '/admin/tv-fgc';
const operations = '/api/admin/junes/operations';
const moves = [49783, 107706];
const scheduleReason = 'Disposable schedule rehearsal across two games.';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const channel = (page: Page, id: number) => page.getByRole('region', { name: 'Channels' })
  .getByRole('button').filter({ hasText: String(id) });
const review = (page: Page) => page.getByRole('region', { name: 'Review decision' });

function game(status: OperatorStatus, gameId: number): OperatorGame {
  const found = status.games.find(item => item.gameId === gameId);
  if (!found) throw new Error('Missing disposable channel ' + gameId);
  return found;
}

async function waitFor(page: Page, path: string, code = 200): Promise<Response> {
  const response = await page.waitForResponse(origin + operations + path, { timeout: 20_000 });
  expect(response.status(), 'Provider ' + path).toBe(code);
  if (code === 200) expect(response.headers()['cache-control']).toContain('no-store');
  return response;
}

async function statusOn(page: Page, action: () => Promise<unknown>): Promise<OperatorStatus> {
  const [response] = await Promise.all([waitFor(page, '/status'), action()]);
  const status: OperatorStatus = await response.json();
  await expect(page.locator('app-tv-admin')).toContainText('Control v' + status.version);
  await expect(button(page, 'Reload status')).toBeEnabled();
  expect(status.games.length).toBe(8);
  expect(status.apiReady && !status.halted && !status.draining).toBe(true);
  return status;
}

async function synced(page: Page, version: number): Promise<OperatorStatus> {
  // The local Junes control loop acknowledges each decision on its next heartbeat.
  // Refresh only status, never reissue a write.
  let status: OperatorStatus;
  await expect.poll(async () => {
    status = await statusOn(page, () => button(page, 'Reload status').click());
    expect(status.version).toBe(version);
    return status.workerFresh && status.synchronized && status.appliedVersion === version;
  }, { intervals: [4500], timeout: 16_000 }).toBe(true);
  return status!;
}

async function preview(page: Page, version: number) {
  const [response] = await Promise.all([
    waitFor(page, '/adjustments/preview'), button(page, 'Preview changes').click()
  ]);
  const { impacts, expectedVersion, changes }: SchedulePreview = await response.json();
  expect(expectedVersion).toBe(version);
  expect(changes.map(item => item.gameId)).toEqual(moves);
  expect(new Set(impacts.map(item => item.programmingDate)).size).toBeGreaterThanOrEqual(2);
  const rows = review(page).getByRole('article');
  await expect(rows).toHaveCount(impacts.length);
  const kinds = new Set<string>();
  for (const [index, impact] of impacts.entries()) {
    const row = rows.nth(index);
    await expect(row).toContainText(impact.programmingDate + ' ET');
    await expect(row).toContainText(impact.startsAt + ' – ' + impact.endsAt);
    for (const item of [impact.before, impact.after]) {
      kinds.add(item.kind);
      if (item.title) await expect(row).toContainText(item.title);
    }
  }
  expect(kinds.has('plannedLive') && kinds.has('gap') && kinds.has('replay')).toBe(true);
  // A version conflict keeps the draft, including the operator's reason.
  const reason = review(page).getByLabel('Reason', { exact: true });
  await expect(reason).toHaveValue(version === 0 ? '' : scheduleReason);
  if (version === 0) await expect(button(page, 'Confirm schedule')).toBeDisabled();
  console.log('Reviewed control v%d, %d segments on %d Eastern dates.', version, impacts.length,
    new Set(impacts.map(item => item.programmingDate)).size);
}

async function submit(page: Page, schedule: boolean, code = 200) {
  const id = await review(page).locator('p code').innerText();
  const label = schedule ? 'Confirm schedule' : 'Confirm delay';
  await review(page).getByLabel('Reason', { exact: true }).fill(
    schedule ? scheduleReason : 'Disposable bracket delay rehearsal.'
  );
  const [decision, status] = await Promise.all([
    waitFor(page, schedule ? '/adjustments/commit' : '/commands', code),
    statusOn(page, () => button(page, label).click())
  ]);
  if (code === 200) {
    const receipt: OperatorReceipt = await decision.json();
    expect(receipt.requestId).toBe(id);
    expect(receipt.version).toBe(status.version);
    expect(receipt.action).toBe(schedule ? 'adjustSchedule' : 'markDelayed');
    await expect(page.locator('app-tv-admin .notice')).toContainText(id);
  } else {
    await expect(page.getByRole('alert').filter({ hasText: 'conflicted' })).toBeVisible();
    await expect(review(page)).toHaveCount(0);
  }
  return { status, id };
}

function assertSchedule(before: OperatorStatus, after: OperatorStatus, shifted: number[]) {
  for (const original of before.games) {
    const next = game(after, original.gameId);
    const moved = shifted.includes(original.gameId);
    expect(next.guideVersion).toBe(original.guideVersion);
    expect(next.scheduleRevision).toBe(original.scheduleRevision + Number(moved));
    if (!moved) {
      expect(next.windows).toEqual(original.windows);
      continue;
    }
    const slot = original.next!;
    const advance = (value: string) => new Date(Date.parse(value) + 300_000).toISOString().slice(0, 19) + value.slice(19);
    const updated = { ...slot, startsAt: advance(slot.startsAt), endsAt: advance(slot.endsAt) };
    expect(next.next).toEqual(updated);
    expect(next.windows).toEqual(original.windows.map(w => w.airingId === slot.airingId ? updated : w));
  }
}

// The operator always goes through Provider. Optional anonymous players have their own isolated contexts.
test.skip(process.env['SENGOKU_LOCAL_TV_ADMIN'] !== '1', 'Requires the disposable TV operator hosts.');
test('TV_FGC Admin through local Provider and Junes', async ({ page, context, baseURL, request, viewers }) => {
  expect(baseURL).toBe(origin);
  expect(process.env['PLAYWRIGHT_REUSE_SERVER']).not.toBe('1');
  const proxy = JSON.parse(await readFile('proxy.local.json', 'utf8'));
  // Only Provider may read the private gateway credentials.
  await access(resolve('../Sengoku-Junes/artifacts/operator-local/connection.json'));
  const marker = resolve('../Sengoku-Backend/.local-e2e/tv-operator/provider.json');
  const { baseUrl } = JSON.parse(await readFile(marker, 'utf8'));
  expect(baseUrl).toBe('https://127.0.0.1:7028');
  for (const path of ['/api/**', '/_local/**']) expect(proxy[path].target).toBe(baseUrl);
  const mode = await request.get('/_local/environment', { maxRedirects: 0 });
  expect(mode.status()).toBe(200);
  expect(await mode.json()).toMatchObject({
    database: 'isolated', startgg: 'synthetic', deliveries: 'captured', dataset: 'synthetic-fixtures'
  });

  const posts: string[] = [];
  let blocked = 0;
  await context.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin || /^\/(?:junes|internal)(?:\/|$)/.test(url.pathname)) {
      blocked++;
      return route.abort();
    }
    if (req.method() === 'POST' && url.pathname.startsWith(operations)) {
      posts.push(url.pathname.slice(operations.length));
      expect(!!req.headers()['x-csrf-token']).toBe(true);
    }
    return route.continue();
  });
  await page.goto(admin);
  await expect(page.locator('app-tv-admin')).toContainText('Sign in with an administrator account');
  await expect(page.locator('nav a[href="/admin/tv-fgc"]')).toHaveCount(0);
  expect((await api(page, operations + '/status')).status).toBe(401);
  await page.locator('app-tv-admin').getByRole('link', { name: 'Sign in' }).click();
  const initial = await statusOn(page, () => signInLocalAdmin(page));
  await expect(page).toHaveURL(admin);
  await expect(page.locator('nav a[href="/admin/tv-fgc"]')).toBeVisible();
  const cookies = (await context.cookies(origin)).filter(cookie => cookie.name.startsWith('__Host-sengoku'));
  expect(cookies.length).toBeGreaterThanOrEqual(2);
  expect(cookies.every(cookie => cookie.secure && cookie.httpOnly && cookie.path === '/')).toBe(true);
  expect(initial.version).toBe(0);
  expect(initial.workerFresh && initial.synchronized).toBe(true);
  expect(game(initial, 33945).canMarkDelayed).toBe(true);
  expect(game(initial, 43868).canMarkDelayed).toBe(false);
  for (const id of moves) expect(game(initial, id).next).toBeTruthy();
  await viewers?.open(initial);
  await channel(page, 43868).click();
  await expect(button(page, 'Mark delayed')).toHaveCount(0);
  await channel(page, 33945).click();
  await button(page, 'Mark delayed').click();
  await expect(review(page)).toContainText(game(initial, 33945).current!.title);
  await expect(button(page, 'Confirm delay')).toBeDisabled();

  // Stage the second tab's review before the first tab advances the shared control version.
  const plan = await context.newPage();
  const baseline = await statusOn(plan, () => plan.goto(admin));
  assertSchedule(initial, baseline, []);
  for (const id of moves) {
    await channel(plan, id).click();
    await expect(plan.locator('fieldset')).toContainText(game(initial, id).next!.title);
    await plan.getByLabel('Start shift (minutes)').fill('5');
    await plan.getByLabel('End shift (minutes)').fill('5');
    await button(plan, 'Add to plan').click();
  }
  await preview(plan, 0);
  expect(posts).toEqual(['/adjustments/preview']);
  const delay = await submit(page, false);
  expect(delay.status.version).toBe(1);
  const afterDelay = await synced(page, 1);
  assertSchedule(initial, afterDelay, []);
  expect(game(afterDelay, 33945).current).toEqual(game(initial, 33945).current);
  expect(game(afterDelay, 33945).state).toBe('backup-replay');
  expect(game(afterDelay, 33945).canMarkDelayed).toBe(false);
  await expect(channel(page, 33945)).toContainText('backup-replay');
  await expect(button(page, 'Mark delayed')).toHaveCount(0);
  console.log('Control v1 synchronized. Strive moved to backup replay with all reservations unchanged.');

  const rejected = await submit(plan, true, 409);
  expect(rejected.status.version).toBe(1);
  assertSchedule(afterDelay, rejected.status, []);
  console.log('Stale schedule confirmation rejected with 409. No partial schedule changes.');
  await preview(plan, 1);
  for (const width of [390, 1440]) {
    await plan.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    expect(await plan.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  const commit = await submit(plan, true);
  expect(commit.status.version).toBe(2);
  expect(commit.id).not.toBe(rejected.id);
  const afterCommit = await synced(plan, 2);
  assertSchedule(afterDelay, afterCommit, moves);
  expect(game(afterCommit, 33945).state).toBe('backup-replay');
  console.log('Control v2 synchronized. Both moves applied once. Six other schedules unchanged.');
  await plan.close();
  await viewers?.verify(afterCommit);

  const restored = await statusOn(page, () => page.reload());
  assertSchedule(afterCommit, restored, []);
  await page.getByText('Find my receipt', { exact: true }).click();
  for (const [id, version] of [[delay.id, 1], [commit.id, 2]] as const) {
    await page.getByLabel('Request ID', { exact: true }).fill(id);
    const [response] = await Promise.all([waitFor(page, '/receipts/' + id), button(page, 'Find receipt').click()]);
    const receipt: OperatorReceipt = await response.json();
    expect(receipt.version).toBe(version);
    expect(receipt.requestId).toBe(id);
    await expect(page.locator('app-tv-admin .notice')).toContainText(id);
  }
  expect(posts).toEqual(['/adjustments/preview', '/commands', '/adjustments/commit',
    '/adjustments/preview', '/adjustments/commit']);
  await button(page, 'Sign out').click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('nav a[href="/admin/tv-fgc"]')).toHaveCount(0);
  expect((await api(page, operations + '/status')).status).toBe(401);
  expect(blocked).toBe(0);
});
