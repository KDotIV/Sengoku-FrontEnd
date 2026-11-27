import { expect, Page } from '@playwright/test';
import { test } from './test-support';
import type { EventFeedDefinition, EventFeedOptions, EventFeedSubscription, FeedDelivery } from '../../src/app/services/feeds.models';
import type { AccountIdentity } from '../../src/app/services/user.service';

// Browser-origin calls prepare admin fixtures and verify server state. Subscription
// actions below run through the routed Angular UI and real FeedsService.
async function api<T>(page: Page, path: string, method = 'GET', body?: unknown, csrf?: string) {
  return page.evaluate(async ({ path, method, body, csrf }) => {
    const response = await fetch(path, {
      method, credentials: 'include',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(csrf ? { 'X-CSRF-TOKEN': csrf } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* Rejected CSRF may return HTML. */ }
    return { status: response.status, data };
  }, { path, method, body, csrf }) as Promise<{ status: number; data: T }>;
}

test('browser session, feed writes, conflicts, captured delivery and logout', async ({ page, context }) => {
  await page.goto('/feeds');
  // This endpoint exists only in the isolated harness. Refuse to write elsewhere.
  expect((await api<unknown[]>(page, '/_local/messages')).status, 'Start the isolated backend harness first.').toBe(200);
  expect((await api(page, '/api/event-feeds/options')).status).toBe(401);
  await page.getByRole('link', { name: 'Sign in to Event Feeds' }).click();
  await page.getByLabel('Email', { exact: true }).fill('admin@local.test');
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/feeds$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  const session = await api<AccountIdentity>(page, '/api/user/Session');
  expect(session.status).toBe(200);
  expect(session.data.isAdmin).toBe(true);
  const cookies = (await context.cookies()).filter(cookie => cookie.name.startsWith('__Host-sengoku'));
  expect(cookies.length).toBeGreaterThanOrEqual(2);
  for (const cookie of cookies) {
    expect(cookie.secure).toBe(true);
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.path).toBe('/');
  }
  const token = (await api<{ requestToken: string }>(page, '/api/user/Csrf')).data.requestToken;
  const options = await api<EventFeedOptions>(page, '/api/event-feeds/options');
  expect(options.status).toBe(200);
  const gameIds = [33945, 48548].filter(id => options.data.games.some(game => game.id === id));
  expect(gameIds).toHaveLength(2);
  const region = options.data.regions.find(region => region.states.includes('GA'));
  expect(region).toBeTruthy();
  const filter = { gameIds, regionIds: [region!.id], attendance: 'InPerson', lookAheadDays: 14,
    minimumEntrants: 0, registrationOpenOnly: true, maxEvents: 5 };
  // The preview POST needs CSRF even though it does not save a definition.
  expect((await api(page, '/api/event-feeds/preview', 'POST', filter)).status).toBe(400);
  const draft = { name: `Browser local ${Date.now()}`, providers: ['Discord'], enabled: true, schedule: { mode: 'OnInsert' }, filter };
  let feedId: string | undefined;
  let subscriptionId: string | undefined;
  try {
    const created = await api<EventFeedDefinition>(page, '/api/event-feeds/create', 'POST', draft, token);
    expect(created.status).toBe(201);
    feedId = created.data.id;
    const update = await api<EventFeedDefinition>(page, `/api/event-feeds/${feedId}`, 'PUT',
      { ...draft, name: draft.name + ' edited', expectedVersion: created.data.version }, token);
    expect(update.status).toBe(200);
    expect(update.data.version).toBeGreaterThan(created.data.version);
    const conflict = await api(page, `/api/event-feeds/${feedId}`, 'PUT', { ...draft, expectedVersion: created.data.version }, token);
    expect(conflict.status).toBe(409);

    await page.getByRole('button', { name: 'Reload feeds', exact: true }).click();
    await page.getByRole('region', { name: 'Feed catalogue' }).getByRole('button', { name: new RegExp(draft.name) }).click();
    await page.getByRole('button', { name: /Email \+ Excel/ }).click();
    await expect(page.getByLabel('Recipient email')).toBeDisabled();
    await expect(page.getByText('This delivery option is planned and cannot send updates yet.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: /Discord Recommended/ }).click();
    await page.getByRole('button', { name: 'Subscribe with Discord', exact: true }).click();
    await expect(page.getByLabel('Discord webhook URL')).toBeEnabled();
    const subscribed = await api<EventFeedSubscription[]>(page, '/api/event-feeds/subscriptions');
    subscriptionId = subscribed.data.find(sub => sub.feedId === feedId)!.id;
    await page.getByLabel('Discord webhook URL').fill('https://discord.com/api/webhooks/123456789012345678/local-only-webhook-token-1234567890');
    await page.getByRole('button', { name: 'Connect webhook', exact: true }).click();
    await expect(page.getByLabel('Discord webhook URL')).toHaveValue('');
    await expect(page.getByText('Discord webhook connected.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect through Discord', exact: true })).toHaveCount(0);
    expect((await api(page, '/api/events/LinkTournamentByEventIdCommand', 'POST', { eventLinkId: 900001, topic: 0 }, token)).status).toBe(200);
    await expect.poll(async () => {
      const history = await api<FeedDelivery[]>(page, `/api/event-feeds/subscriptions/${subscriptionId}/deliveries`);
      expect(history.status).toBe(200);
      return history.data.some(delivery => delivery.status === 'Sent');
    }, { timeout: 90_000, intervals: [1000, 2000, 5000] }).toBe(true);
    await page.getByRole('button', { name: 'Refresh preview', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Guilty Gear Strive', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Granblue Fantasy Versus: Rising', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Refresh history', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Recent deliveries' })).toContainText('Sent');
    await page.getByRole('button', { name: /My Subscriptions/ }).click();
    await expect(page.getByRole('region', { name: 'My subscriptions', exact: true })).toContainText(draft.name);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: 'tmp/batch-two-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: 'tmp/batch-two-mobile.png', fullPage: true });
    const captures = await api<unknown[]>(page, '/_local/messages');
    expect(JSON.stringify(captures.data)).toContain('Guilty Gear Strive');
    expect(JSON.stringify(captures.data)).toContain('Granblue Fantasy Versus Rising');
    expect((await api(page, '/assets/game-headers/33945.jpg')).status).toBe(200);
    await page.getByRole('button', { name: 'Unsubscribe', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm unsubscribe', exact: true }).click();
    await expect(page.getByText('Unsubscribed. The shared feed and Discord webhook are unchanged.', { exact: true })).toBeVisible();
    expect((await api(page, `/api/event-feeds/subscriptions/${subscriptionId}`)).status).toBe(404);
    subscriptionId = undefined;
    // Unsubscribing must leave the shared definition intact.
    expect((await api(page, `/api/event-feeds/${feedId}`)).status).toBe(200);
  } finally {
    if (subscriptionId) await api(page, `/api/event-feeds/subscriptions/${subscriptionId}`, 'DELETE', undefined, token);
    if (feedId) expect((await api(page, `/api/event-feeds/${feedId}`, 'DELETE', undefined, token)).status).toBe(204);
  }
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  expect((await api(page, '/api/user/Session')).status).toBe(401);
  expect((await api(page, '/api/event-feeds/subscriptions')).status).toBe(401);
});
