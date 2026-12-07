import { expect, Page, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { feedOptions, testFeed, testPreview, testSubscription } from '../../src/app/components/feeds/feeds.test-data';
import { EventFeedDefinition, EventFeedSubscription, FeedDelivery } from '../../src/app/services/feeds.models';

const base = '/api/event-feeds';
const secondFeedId = '77777777-7777-4777-8777-777777777777';
const firstName = 'Southeast anime events';
const secondName = 'Southeast Tekken events';

async function setup(page: Page, admin = true) {
  const first = structuredClone(testFeed);
  const second: EventFeedDefinition = { ...structuredClone(testFeed), id: secondFeedId, name: secondName,
    filter: { ...structuredClone(testFeed.filter), gameIds: [49783] } };
  const subscription: EventFeedSubscription = { ...structuredClone(testSubscription), enabled: true,
    connectionStatus: 'Connected', cooldownHours: 12, discordGuildId: '100000000000000001', discordChannelId: '100000000000000002' };
  const data = { admin, definitions: [first, second], subscriptions: [subscription],
    historyRequests: 0, subscriptionStatus: 200, historyGate: undefined as Promise<void> | undefined,
    unexpected: [] as string[], writes: [] as string[], previewReads: 0 };
  const history: FeedDelivery[] = Array.from({ length: 50 }, (_, index) => ({
    id: `synthetic-delivery-${index}`, feedId: testFeed.id, subscriptionId: testSubscription.id,
    status: index === 0 ? 'Sent' : 'Skipped', attempts: index === 0 ? 1 : 0,
    scheduledFor: '2026-12-06T18:00:00Z', completedAt: '2026-12-06T18:01:00Z', messageId: null, outcome: null
  }));
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.hostname !== '127.0.0.1') return route.abort();
    // Preview artwork normally comes from Provider. Use the same local game art
    // for this synthetic acceptance; never escape to the backend asset proxy.
    if (path.startsWith('/assets/game-headers/')) {
      const image = path.endsWith('33945.jpg') ? 'Striveheader.jpg'
        : path.endsWith('48548.jpg') ? 'GBVSRheader.jpg' : path.endsWith('49783.png') ? 'T8header.png' : null;
      return image ? route.fulfill({ path: 'public/TournamentCards/' + image }) : route.abort();
    }
    if (!path.startsWith('/api/')) return route.continue();
    if (path === '/api/user/Session') return route.fulfill({ json: {
      userId: 1, playerId: 2, userName: 'Synthetic feed reviewer', isAdmin: data.admin
    } });
    if (path === '/api/user/Csrf') return route.fulfill({ json: { requestToken: 'synthetic-feed-preview-token' } });
    if (path === base + '/options') return route.fulfill({ json: { ...feedOptions,
      games: [...feedOptions.games, { id: 49783, name: 'Tekken 8' }] } });
    if (path === base && request.method() === 'GET') return route.fulfill({ json: data.definitions });
    if (path === base + '/subscriptions') return route.fulfill({ json: data.subscriptions });
    if (path === base + '/subscriptions/' + subscription.id) {
      return route.fulfill({ status: data.subscriptionStatus, json: data.subscriptionStatus === 200 ? subscription : {} });
    }
    if (path === base + '/subscriptions/' + subscription.id + '/deliveries') {
      data.historyRequests++;
      if (data.historyGate) await data.historyGate;
      return route.fulfill({ json: history });
    }
    if (path === base + '/preview' && request.method() === 'POST') {
      data.previewReads++;
      const filter = request.postDataJSON() as { gameIds: number[] };
      return route.fulfill({ json: filter.gameIds.includes(33945) ? testPreview
        : { events: [], hasMore: false, generatedAtUtc: testPreview.generatedAtUtc } });
    }
    if (request.method() !== 'GET') data.writes.push(`${request.method()} ${path}`);
    data.unexpected.push(`${request.method()} ${path}`);
    return route.fulfill({ status: 404, json: {} });
  });
  return data;
}

const selected = (page: Page) => page.getByRole('region', { name: 'Selected feed', exact: true });
const destination = (page: Page) => page.getByRole('region', { name: 'Your Discord subscription', exact: true });
const upcoming = (page: Page) => page.getByRole('region', { name: 'Upcoming events', exact: true });
const history = (page: Page) => page.getByRole('region', { name: 'Delivery history', exact: true });
const catalogue = (page: Page) => page.getByRole('region', { name: 'Feed catalogue', exact: true });
const subscriptions = (page: Page) => page.getByRole('region', { name: 'My subscriptions', exact: true });

test('selected admin feed uses desktop columns, mobile stacking and puts history after the preview', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/feeds');
  await page.getByLabel('Find a feed', { exact: true }).fill('anime');
  await page.getByRole('combobox', { name: 'Game', exact: true }).selectOption('33945');
  const card = catalogue(page).getByRole('button', { name: new RegExp(firstName) });
  await card.focus(); await card.press('Enter');
  await expect(selected(page).getByRole('heading', { name: firstName, exact: true })).toBeFocused();
  await expect(destination(page).getByRole('button', { name: 'Refresh status', exact: true })).toBeEnabled();
  await expect(upcoming(page).getByRole('heading', { name: 'Local Anime Tournament', exact: true }).first()).toBeVisible();
  await expect(history(page).getByRole('listitem')).toHaveCount(50);
  await expect(catalogue(page)).toHaveCount(0);
  await expect(page.getByLabel('Find a feed', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Game', exact: true })).toHaveCount(0);
  await expect(page.getByText(secondName, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Catalogue', exact: true })).toHaveCount(0);
  const layouts: Array<Record<string, unknown>> = [];
  await mkdir('tmp/feed-selected-review', { recursive: true });
  for (const width of [1920, 1366, 390, 320]) {
    const height = width > 640 ? 900 : 844;
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    const left = (await selected(page).boundingBox())!, right = (await destination(page).boundingBox())!;
    const preview = (await upcoming(page).boundingBox())!, delivery = (await history(page).boundingBox())!;
    await page.screenshot({ path: `tmp/feed-selected-review/admin-${width}.png`, fullPage: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width > 640) {
      expect(Math.abs(left.y - right.y)).toBeLessThan(2);
      expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
      expect(left.width).toBeGreaterThan(300); expect(right.width).toBeGreaterThan(300);
      expect(left.y).toBeGreaterThanOrEqual(0); expect(right.y).toBeGreaterThanOrEqual(0);
      expect(left.y + left.height, JSON.stringify({ width, height, left })).toBeLessThanOrEqual(height);
      expect(right.y + right.height, JSON.stringify({ width, height, right })).toBeLessThanOrEqual(height);
    } else {
      expect(Math.abs(left.x - right.x)).toBeLessThan(2);
      expect(right.y).toBeGreaterThanOrEqual(left.y + left.height);
    }
    expect(preview.y).toBeGreaterThanOrEqual(Math.max(left.y + left.height, right.y + right.height));
    expect(delivery.y).toBeGreaterThanOrEqual(preview.y + preview.height);
    layouts.push({ width, height, overview: left, subscription: right, previewTop: preview.y, historyTop: delivery.y });
    if (width < 640) {
      await selected(page).screenshot({ path: `tmp/feed-selected-review/admin-summary-${width}.png` });
      await page.locator('.detail-grid').screenshot({ path: `tmp/feed-selected-review/admin-detail-${width}.png` });
    }
  }
  await page.getByRole('button', { name: '← Back to catalogue', exact: true }).click();
  await expect(card).toBeFocused();
  await expect(page.getByLabel('Find a feed', { exact: true })).toHaveValue('anime');
  await expect(page.getByRole('combobox', { name: 'Game', exact: true })).toHaveValue('33945');
  await expect(catalogue(page).getByRole('button')).toHaveCount(1);
  await expect(selected(page)).toHaveCount(0);
  expect(data.historyRequests).toBeGreaterThan(0);
  expect(data.previewReads).toBeGreaterThan(0);
  expect(data.writes).toEqual([]); expect(data.unexpected).toEqual([]);
  await writeFile('tmp/feed-selected-review/layout-evidence.json', JSON.stringify({ source: 'Synthetic intercepted Provider responses, including 50 delivery rows', layouts, apiWrites: data.writes, historyRequests: data.historyRequests }, null, 2));
});

test('subscription selection restores its filtered view and regular users neither see nor request delivery history', async ({ page }) => {
  const data = await setup(page, false);
  await page.goto('/feeds');
  await page.getByRole('button', { name: 'My Subscriptions (1)', exact: true }).click();
  await page.getByLabel('Find a feed', { exact: true }).fill('anime');
  await page.getByRole('combobox', { name: 'Game', exact: true }).selectOption('33945');
  const card = subscriptions(page).getByRole('button', { name: new RegExp(firstName) });
  await card.click();
  await expect(destination(page).getByRole('button', { name: 'Refresh status', exact: true })).toBeEnabled();
  await expect(history(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Delivery history', exact: true })).toHaveCount(0);
  await expect(destination(page)).toContainText('12 hours apart');
  await destination(page).getByRole('button', { name: 'Refresh status', exact: true }).click();
  await expect(destination(page).getByRole('button', { name: 'Refresh status', exact: true })).toBeEnabled();
  expect(data.historyRequests).toBe(0);
  await page.getByRole('button', { name: '← Back to my subscriptions', exact: true }).click();
  await expect(card).toBeFocused();
  await expect(page.getByRole('button', { name: 'My Subscriptions (1)', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Find a feed', { exact: true })).toHaveValue('anime');
  await expect(page.getByRole('combobox', { name: 'Game', exact: true })).toHaveValue('33945');
  expect(data.writes).toEqual([]); expect(data.unexpected).toEqual([]);
});

test('unsubscribed Discord setup and planned channels stay distinct without creating subscriptions', async ({ page }) => {
  const data = await setup(page, false);
  await page.goto('/feeds');
  await catalogue(page).getByRole('button', { name: new RegExp(secondName) }).click();
  await expect(destination(page).getByRole('button', { name: 'Subscribe with Discord', exact: true })).toBeEnabled();
  await expect(history(page)).toHaveCount(0);
  await selected(page).getByRole('button', { name: /Email \+ Excel/ }).click();
  await expect(selected(page)).toContainText('This delivery option is planned and cannot send updates yet');
  await expect(selected(page).getByLabel('Recipient email', { exact: true })).toBeDisabled();
  await expect(selected(page).getByRole('button', { name: 'Set up email delivery — unavailable', exact: true })).toBeDisabled();
  await expect(destination(page).getByRole('button', { name: 'Choose Discord', exact: true })).toBeEnabled();
  await expect(destination(page).getByRole('button', { name: 'Subscribe with Discord', exact: true })).toHaveCount(0);
  await expect(upcoming(page)).toContainText('No upcoming brackets match this feed right now.');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await destination(page).screenshot({ path: 'tmp/feed-selected-review/planned-mobile.png' });
  await selected(page).getByRole('button', { name: /^Discord Recommended/ }).click();
  await expect(destination(page).getByRole('button', { name: 'Subscribe with Discord', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '← Back to catalogue', exact: true }).click();
  await catalogue(page).getByRole('button', { name: new RegExp(firstName) }).click();
  await selected(page).getByRole('button', { name: /Twitter \/ X/ }).click();
  await expect(selected(page)).toContainText('Twitter / X updates');
  await expect(destination(page).getByRole('button', { name: 'Refresh status', exact: true })).toBeEnabled();
  expect(data.historyRequests).toBe(0);
  expect(data.writes).toEqual([]); expect(data.unexpected).toEqual([]);
});

test('session loss discards pending admin history and a restored regular session never fetches it', async ({ page }) => {
  const data = await setup(page);
  let release!: () => void;
  data.historyGate = new Promise<void>(resolve => release = resolve);
  await page.goto('/feeds');
  await catalogue(page).getByRole('button', { name: new RegExp(firstName) }).click();
  await expect(history(page)).toContainText('Loading delivery history');
  await expect(destination(page).getByRole('button', { name: 'Refresh status', exact: true })).toBeEnabled();
  data.subscriptionStatus = 401;
  await destination(page).getByRole('button', { name: 'Refresh status', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Sign in to Event Feeds', exact: true })).toBeVisible();
  await expect(history(page)).toHaveCount(0);
  release(); data.historyGate = undefined;
  await expect(page.getByRole('list', { name: 'Recent deliveries', exact: true })).toHaveCount(0);
  const before = data.historyRequests;
  data.admin = false; data.subscriptionStatus = 200;
  await page.reload();
  await catalogue(page).getByRole('button', { name: new RegExp(firstName) }).click();
  await expect(destination(page).getByRole('button', { name: 'Refresh status', exact: true })).toBeEnabled();
  await expect(history(page)).toHaveCount(0);
  expect(data.historyRequests).toBe(before);
  expect(data.writes).toEqual([]); expect(data.unexpected).toEqual([]);
});
