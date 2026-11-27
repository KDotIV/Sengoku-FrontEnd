import { expect } from '@playwright/test';
import { api, test } from './test-support';
import type { EventFeedDefinition, MajorCalendarEdition } from '../../src/app/services/feeds.models';

test('admin feed and calendar UI handles concurrent edits, withdrawal and deletion', async ({ page }) => {
  await page.goto('/feeds/admin');
  expect((await api(page, '/_local/messages')).status).toBe(200);
  await page.locator('app-feed-admin').getByRole('link', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('admin@local.test');
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/feeds\/admin$/);
  const token = (await api<{ requestToken: string }>(page, '/api/user/Csrf')).data.requestToken;
  const name = `Admin browser ${Date.now()}`;
  let feedId: string | undefined;
  let calendarId: number | undefined;
  try {
    const editor = page.getByRole('region', { name: 'Feed editor', exact: true });
    await editor.getByLabel('Feed name', { exact: true }).fill(name);
    await editor.getByLabel('Guilty Gear Strive', { exact: true }).check();
    await editor.getByLabel(/^Southeast/).check();
    await editor.getByLabel('Enabled for subscriptions').check();
    await editor.getByRole('combobox', { name: 'Schedule', exact: true }).selectOption('Daily');
    await editor.getByLabel('Daily time (UTC)').fill('15:30');
    await editor.getByRole('button', { name: 'Create feed', exact: true }).click();
    await expect(editor.getByText('Saved. The current version has been loaded.')).toBeVisible();
    const original = (await api<EventFeedDefinition[]>(page, '/api/event-feeds')).data.find(f => f.name === name)!;
    feedId = original.id;
    expect(original.schedule).toMatchObject({ mode: 'Daily', utcTime: '15:30' });
    await editor.getByLabel('Feed name', { exact: true }).fill(name + ' local edit');
    expect((await api(page, `/api/event-feeds/${feedId}`, 'PUT', { ...original, name: name + ' other admin', expectedVersion: original.version }, token)).status).toBe(200);
    await editor.getByRole('button', { name: 'Save feed changes', exact: true }).click();
    await expect(editor.getByRole('region', { name: 'Review saved changes' })).toContainText(name + ' other admin');
    await expect(editor.getByLabel('Feed name', { exact: true })).toHaveValue(name + ' local edit');
    await editor.getByRole('button', { name: 'Keep draft after review' }).click();
    await editor.getByRole('button', { name: 'Save feed changes', exact: true }).click();
    await expect(editor.getByText('Saved. The current version has been loaded.')).toBeVisible();
    expect((await api<EventFeedDefinition>(page, `/api/event-feeds/${feedId}`)).data.version).toBe(original.version + 2);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: 'tmp/batch-three-feed-desktop.png', fullPage: true });
    await editor.getByRole('button', { name: 'Delete shared feed', exact: true }).click();
    await editor.getByRole('button', { name: 'Confirm delete feed', exact: true }).click();
    await expect(editor.getByText('Shared feed deleted.', { exact: true })).toBeVisible();
    expect((await api(page, `/api/event-feeds/${feedId}`)).status).toBe(404); feedId = undefined;

    await page.getByRole('button', { name: 'Major-event calendar', exact: true }).click();
    await page.getByText('Starter majors · researched November 27, 2026', { exact: true }).click();
    const starter = page.locator('article').filter({ has: page.getByRole('heading', { name: 'COMBO BREAKER 2026', exact: true }) });
    await starter.getByRole('button', { name: 'Use starter draft' }).click();
    const calendar = page.getByRole('region', { name: 'Calendar editor', exact: true });
    await expect(calendar.getByLabel('Edition name', { exact: true })).toHaveValue('COMBO BREAKER 2026');
    await expect(calendar.getByLabel('Active in matching feeds')).not.toBeChecked();
    await page.getByText('Starter majors · researched November 27, 2026', { exact: true }).click();
    await calendar.getByLabel('Edition name', { exact: true }).fill(name + ' major');
    await calendar.getByLabel('Starts at', { exact: true }).fill('2027-05-22T09:00:00-05:00');
    await calendar.getByLabel('Ends at (optional)', { exact: true }).fill('2027-05-24T18:00:00-05:00');
    await calendar.getByLabel('Active in matching feeds').check();
    await calendar.getByRole('button', { name: 'Create calendar edition', exact: true }).click();
    await expect(calendar.getByText('Saved. The current version has been loaded.')).toBeVisible();
    const edition = (await api<MajorCalendarEdition[]>(page, '/api/event-feeds/major-calendar')).data.find(e => e.name === name + ' major')!;
    calendarId = edition.id;
    const parentId = 1_000_000_000 + calendarId; // Unique synthetic association per disposable calendar record.
    expect(Date.parse(edition.startsAt)).toBe(Date.parse('2027-05-22T14:00:00Z'));
    await calendar.getByLabel('Edition name', { exact: true }).fill(name + ' retained draft');
    expect((await api(page, `/api/event-feeds/major-calendar/${calendarId}`, 'PUT', { ...edition, name: name + ' server version', startggId: parentId }, token)).status).toBe(200);
    await calendar.getByRole('button', { name: 'Save calendar changes' }).click();
    await expect(calendar.getByRole('region', { name: 'Review saved changes' })).toContainText(name + ' server version');
    await calendar.getByRole('button', { name: 'Keep draft after review' }).click();
    await expect(calendar.getByLabel('Parent Start.gg tournament ID (optional)')).toBeDisabled();
    await expect(calendar.getByLabel('Parent Start.gg tournament ID (optional)')).toHaveValue(String(parentId));
    await calendar.getByLabel('Active in matching feeds').uncheck();
    await calendar.getByRole('button', { name: 'Save calendar changes' }).click();
    await expect(calendar.getByText('Saved. The current version has been loaded.')).toBeVisible();
    const saved = (await api<MajorCalendarEdition[]>(page, '/api/event-feeds/major-calendar')).data.find(e => e.id === calendarId)!;
    expect(saved.active).toBe(false); expect(saved.name).toBe(name + ' retained draft'); expect(saved.startggId).toBe(parentId);
    expect(saved.version).toBe(edition.version + 2);
    await page.screenshot({ path: 'tmp/batch-three-calendar-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: 'tmp/batch-three-calendar-mobile.png', fullPage: true });
  } finally {
    if (feedId) await api(page, `/api/event-feeds/${feedId}`, 'DELETE', undefined, token);
    if (calendarId) {
      // Calendar has no DELETE. Withdraw the synthetic record; the disposable DB is removed on shutdown.
      const edition = (await api<MajorCalendarEdition[]>(page, '/api/event-feeds/major-calendar')).data.find(e => e.id === calendarId);
      if (edition?.active) await api(page, `/api/event-feeds/major-calendar/${calendarId}`, 'PUT', { ...edition, active: false }, token);
    }
  }
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  await page.goto('/feeds/admin');
  await expect(page.locator('app-feed-admin')).toContainText('Sign in with an administrator');
  expect((await api(page, '/api/event-feeds/major-calendar')).status).toBe(401);

  // A newly registered local account has no admin role. Verify both the direct
  // route and actual server authorization, not just hidden navigation controls.
  const regularEmail = `regular-${Date.now()}@local.test`;
  const anonymousToken = (await api<{ requestToken: string }>(page, '/api/user/Csrf')).data.requestToken;
  const registration = await api(page, '/api/user/CreateUser', 'POST', { userName: `Local regular ${Date.now()}`, email: regularEmail, password: 'LocalOnly-12345!' }, anonymousToken);
  expect([200, 201]).toContain(registration.status);
  await page.locator('app-feed-admin').getByRole('link', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill(regularEmail);
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('app-feed-admin')).toContainText('Administrator access is required');
  await expect(page.getByRole('button', { name: 'Create feed', exact: true })).toHaveCount(0);
  const regularToken = (await api<{ requestToken: string }>(page, '/api/user/Csrf')).data.requestToken;
  expect((await api(page, '/api/event-feeds/major-calendar')).status).toBe(403);
  expect((await api(page, '/api/event-feeds/create', 'POST', {}, regularToken)).status).toBe(403);
  expect((await api(page, '/api/event-feeds/11111111-1111-4111-8111-111111111111', 'PUT', {}, regularToken)).status).toBe(403);
  expect((await api(page, '/api/event-feeds/11111111-1111-4111-8111-111111111111', 'DELETE', undefined, regularToken)).status).toBe(403);
  expect((await api(page, '/api/event-feeds/major-calendar', 'POST', {}, regularToken)).status).toBe(403);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
});
