import { expect, Page, test } from '@playwright/test';
import { feedOptions, testFeed, testSubscription } from '../../src/app/components/feeds/feeds.test-data';
import { CreateEventFeedRequest, EventFeedDefinition, EventFeedSubscription } from '../../src/app/services/feeds.models';

const base = '/api/event-feeds';
const createdId = '33333333-3333-4333-8333-333333333333';

async function setup(page: Page) {
  const data = {
    definitions: [{ ...structuredClone(testFeed), cooldownHours: 12 }] as EventFeedDefinition[],
    subscription: { ...structuredClone(testSubscription), enabled: true, cooldownHours: 12 } as EventFeedSubscription,
    writes: [] as Array<{ method: string; body: CreateEventFeedRequest & { expectedVersion?: number } }>,
    conflict: false,
    unexpectedApi: [] as string[]
  };
  // Keep the test secret-free and isolated even if an optional component adds a request.
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (!path.startsWith('/api/')) return route.continue();
    if (path === '/api/user/Session') return route.fulfill({ json: { userId: 1, playerId: 2, userName: 'Synthetic admin', isAdmin: true } });
    if (path === '/api/user/Csrf') return route.fulfill({ json: { requestToken: 'synthetic-feed-csrf' } });
    if (path === base + '/options') return route.fulfill({ json: { ...feedOptions, schedules: [
      { id: 'OnInsert', name: 'When events arrive', defaultIntervalHours: null, requiresUtcTime: false },
      { id: 'Daily', name: 'Daily', defaultIntervalHours: null, requiresUtcTime: true },
      { id: 'Interval', name: 'Interval', defaultIntervalHours: 6, requiresUtcTime: false }
    ] } });
    if (path === base && request.method() === 'GET') return route.fulfill({ json: data.definitions });
    if (path === base + '/subscriptions') return route.fulfill({ json: [data.subscription] });
    if (path === base + '/subscriptions/' + data.subscription.id) return route.fulfill({ json: data.subscription });
    if (path === base + '/subscriptions/' + data.subscription.id + '/deliveries') return route.fulfill({ json: [] });
    if (path === base + '/preview') return route.fulfill({ json: { events: [], hasMore: false, generatedAtUtc: '2026-12-06T18:00:00Z' } });
    if ((path === base + '/create' && request.method() === 'POST') ||
        (path === base + '/' + createdId && request.method() === 'PUT')) {
      expect(request.headers()['x-csrf-token']).toBe('synthetic-feed-csrf');
      const body = request.postDataJSON() as CreateEventFeedRequest & { expectedVersion?: number };
      data.writes.push({ method: request.method(), body });
      const previous = data.definitions.find(feed => feed.id === createdId);
      if (data.conflict && previous) {
        data.conflict = false;
        previous.cooldownHours = 48; previous.version++;
        return route.fulfill({ status: 409, json: { response: 'The feed changed. Reload before saving.' } });
      }
      if (previous) expect(body.expectedVersion).toBe(previous.version);
      const saved: EventFeedDefinition = { ...body, id: createdId, createdByUserId: 1,
        version: (previous?.version ?? 0) + 1, cooldownHours: body.cooldownHours ?? previous?.cooldownHours ?? 5 };
      data.definitions = [...data.definitions.filter(feed => feed.id !== createdId), saved];
      return route.fulfill({ status: previous ? 200 : 201, json: saved });
    }
    data.unexpectedApi.push(request.method() + ' ' + path);
    return route.fulfill({ status: 404, json: {} });
  });
  return data;
}

test('admin cooldown defaults, zero, integer validation and conflict recovery through the rendered editor', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/feeds/admin');
  const editor = page.getByRole('region', { name: 'Feed editor', exact: true });
  const cooldown = editor.getByLabel('Delivery cooldown (hours)', { exact: true });
  await expect(cooldown).toHaveValue('5');
  await editor.getByLabel('Feed name', { exact: true }).fill('Synthetic configurable cooldown');
  await editor.getByLabel('Guilty Gear Strive', { exact: true }).check();
  await editor.getByLabel(/^Southeast/).check();
  await cooldown.fill('0');
  await editor.getByRole('combobox', { name: 'Schedule', exact: true }).selectOption('Daily');
  await expect(cooldown).toHaveValue('0');
  await editor.getByRole('button', { name: 'Create feed', exact: true }).click();
  const savedNotice = editor.getByText('Saved. The current version has been loaded.');
  await expect(savedNotice).toBeVisible();
  expect(data.writes).toHaveLength(1);
  expect(data.writes[0].body.cooldownHours).toBe(0);
  expect(data.writes[0].body.schedule.mode).toBe('Daily');

  const save = editor.getByRole('button', { name: 'Save feed changes', exact: true });
  for (const invalid of ['-1', '169', '1.5']) {
    await cooldown.fill(invalid);
    await save.click();
    expect(data.writes).toHaveLength(1);
  }
  await cooldown.fill('168');
  await editor.getByRole('combobox', { name: 'Schedule', exact: true }).selectOption('Interval');
  await expect(cooldown).toHaveValue('168');
  await save.click();
  await expect(savedNotice).toBeVisible();
  await expect.poll(() => data.writes.length).toBe(2);
  expect(data.writes[1].body).toMatchObject({ cooldownHours: 168, expectedVersion: 1, schedule: { mode: 'Interval', intervalHours: 6 } });

  // Blank edits preserve the saved policy instead of resetting it to the create default.
  await cooldown.fill('');
  await save.click();
  await expect.poll(() => data.writes.length).toBe(3);
  await expect(cooldown).toHaveValue('168');
  expect(data.writes[2].body.cooldownHours == null).toBe(true);

  await cooldown.fill('24'); data.conflict = true;
  await save.click();
  const review = editor.getByRole('region', { name: 'Review saved changes' });
  const row = review.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Delivery cooldown (hours)', exact: true }) });
  await expect(row.getByRole('cell').nth(0)).toContainText('24');
  await expect(row.getByRole('cell').nth(1)).toContainText('48');
  await expect(cooldown).toHaveValue('24');
  await expect(save).toBeDisabled();
  expect(data.writes).toHaveLength(4);
  await review.getByRole('button', { name: 'Keep draft after review' }).click();
  await save.click();
  await expect.poll(() => data.writes.length).toBe(5);
  await expect(savedNotice).toBeVisible();
  expect(data.writes[4].body).toMatchObject({ cooldownHours: 24, expectedVersion: 4 });
  await page.screenshot({ path: 'test-results/feeds/admin-cooldown-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cooldown).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/feeds/admin-cooldown-mobile.png', fullPage: true });
  expect(data.unexpectedApi).toEqual([]);
});

test('subscription messaging follows refreshed effective cooldowns without promising delivery', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/feeds');
  await page.getByRole('button', { name: 'My Subscriptions (1)', exact: true }).click();
  await page.getByRole('region', { name: 'My subscriptions', exact: true }).getByRole('button').click();
  const subscription = page.locator('app-feed-subscription');
  const policy = subscription.locator('.cooldown-policy');
  const refresh = subscription.getByRole('button', { name: 'Refresh status', exact: true });
  await expect(policy).toContainText('12 hours apart');
  data.subscription.cooldownHours = 1;
  await refresh.click();
  await expect(policy).toContainText('1 hour apart');
  await expect(policy).not.toContainText('1 hours');
  data.subscription.cooldownHours = 0;
  await refresh.click();
  await expect(policy).toContainText('No extra cooldown');
  await expect(policy).toContainText('Scheduled checks and delivery retry delays still apply');
  await expect(subscription).toContainText('A saved connection does not guarantee delivery');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/feeds/subscription-cooldown-mobile.png', fullPage: true });
  delete data.subscription.cooldownHours;
  await refresh.click();
  await expect(policy).toContainText('cooldown is unavailable');
  await expect(policy).not.toContainText('5 hours');
  expect(data.writes).toHaveLength(0);
  expect(data.unexpectedApi).toEqual([]);
});
