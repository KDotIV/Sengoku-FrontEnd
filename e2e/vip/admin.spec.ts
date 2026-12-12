import { expect, Page, test } from '@playwright/test';

interface Source {
  key: string; name: string; kind: 'twitch' | 'youtube_channel' | 'youtube_video';
  externalId: string; timeZone: string; enabled: boolean; version: number;
  windows: Array<{ dayOfWeek: number; startsAt: string; durationMinutes: number; gameId?: number | null }>;
}
const base = '/api/admin/vip-sources';
const channel = { gameId: 33945, name: 'Synthetic Strive' };
const source: Source = { key: 'synthetic-weekly', name: 'Synthetic weekly', kind: 'twitch',
  externalId: 'syntheticlocal', timeZone: 'America/New_York', enabled: true, version: 3,
  windows: [{ dayOfWeek: 0, startsAt: '19:00', durationMinutes: 60, gameId: null }] };

async function setup(page: Page, role: 'admin' | 'member' | 'anonymous' = 'admin') {
  const data = { sources: [structuredClone(source)], puts: [] as Source[], reads: 0, catalogueReads: 0, catalogueDown: false,
    conflict: false, loseResponse: false, deny: false, unexpected: [] as string[] };
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (path === '/junes/api/tv/channels') {
      expect(req.method()).toBe('GET');
      expect(req.headers()['x-csrf-token']).toBeUndefined();
      expect(req.headers()['x-junes-admin-key']).toBeUndefined();
      expect(req.headers()['authorization']).toBeUndefined();
      data.catalogueReads++;
      return data.catalogueDown ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: [channel] });
    }
    if (!path.startsWith('/api/') && !path.startsWith('/junes/')) return route.continue();
    if (path === '/api/user/Session') return role === 'anonymous'
      ? route.fulfill({ status: 401, json: {} })
      : route.fulfill({ json: { userId: 1, playerId: 2, userName: 'Synthetic account', isAdmin: role === 'admin' } });
    if (path === '/api/user/Csrf') return route.fulfill({ json: { requestToken: 'synthetic-vip-token' } });
    if (path === base && req.method() === 'GET') {
      data.reads++; return route.fulfill({ json: data.sources });
    }
    if (path.startsWith(base + '/') && req.method() === 'PUT') {
      const body = req.postDataJSON() as Source;
      expect(req.headers()['x-csrf-token']).toBe('synthetic-vip-token');
      expect(req.headers()['x-junes-admin-key']).toBeUndefined();
      expect(body.key).toBe(decodeURIComponent(path.slice(base.length + 1)));
      expect(Object.keys(body).sort()).toEqual(['enabled', 'externalId', 'key', 'kind', 'name', 'timeZone', 'version', 'windows']);
      data.puts.push(structuredClone(body));
      if (data.deny) return route.fulfill({ status: 403, json: { title: 'Administrator access is required.' } });
      const saved = data.sources.find(s => s.key === body.key);
      if (data.conflict && saved) {
        data.conflict = false; saved.name = 'Concurrent administrator name'; saved.version++;
        return route.fulfill({ status: 409, json: { title: 'The source has changed.' } });
      }
      expect(body.version).toBe(saved?.version ?? 0);
      const next = { ...structuredClone(body), version: body.version + 1 };
      data.sources = [...data.sources.filter(s => s.key !== body.key), next];
      if (data.loseResponse) { data.loseResponse = false; return route.abort('failed'); }
      return route.fulfill({ json: next });
    }
    data.unexpected.push(req.method() + ' ' + path);
    return route.fulfill({ status: 404, json: {} });
  });
  return data;
}

test('creates explicit disabled sources, reviews conflicts and disables with a complete versioned document', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/admin/vip-sources');
  await expect(page.getByRole('heading', { name: 'VIP sources', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'New source', exact: true }).click();
  await page.getByLabel('Source key', { exact: true }).fill('synthetic-created');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic created source');
  await page.getByLabel('Provider identity', { exact: true }).fill('syntheticcreated');
  await page.getByLabel('Time zone', { exact: true }).fill('UTC');
  await expect(page.getByLabel('Enabled', { exact: true })).not.toBeChecked();
  await page.getByRole('button', { name: 'Add window', exact: true }).click();
  await page.getByRole('combobox', { name: 'Day', exact: true }).selectOption({ label: 'Sunday' });
  await page.getByLabel('Starts at', { exact: true }).fill('19:00');
  await page.getByLabel('Duration (minutes)', { exact: true }).fill('60');
  const game = page.getByRole('combobox', { name: 'Game', exact: true });
  await game.selectOption({ label: channel.name });
  await page.getByRole('button', { name: 'Create source', exact: true }).click();
  const save = page.getByRole('button', { name: 'Save changes', exact: true });
  await expect(save).toBeEnabled();
  expect(data.puts[0]).toMatchObject({ key: 'synthetic-created', enabled: false, version: 0,
    windows: [{ dayOfWeek: 0, startsAt: '19:00', durationMinutes: 60, gameId: channel.gameId }] });
  await expect(game.locator('option:checked')).toHaveText(channel.name);
  expect(data.catalogueReads).toBe(1);
  await expect(page.getByLabel('Source key', { exact: true })).toHaveAttribute('readonly', '');

  await page.getByLabel('Name', { exact: true }).fill('Retained draft name');
  await page.getByLabel('Enabled', { exact: true }).check();
  data.conflict = true; await save.click();
  const review = page.getByRole('region', { name: 'Review saved changes', exact: true });
  await expect(review).toContainText('Retained draft name');
  await expect(review).toContainText('Concurrent administrator name');
  await expect(save).toBeDisabled();
  expect(data.puts).toHaveLength(2);
  await review.getByRole('button', { name: 'Keep draft after review' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Retained draft name');
  await save.click(); await expect(save).toBeEnabled();
  expect(data.puts[2]).toMatchObject({ version: 2, name: 'Retained draft name', enabled: true, windows: data.puts[0].windows });

  await page.getByRole('button', { name: 'Disable source', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm disable', exact: true }).click();
  await expect(page.getByLabel('Enabled', { exact: true })).not.toBeChecked();
  await expect(save).toBeEnabled();
  expect(data.puts).toHaveLength(4);
  expect(data.puts[3]).toEqual({ ...data.puts[2], version: 3, enabled: false });
  await page.screenshot({ path: 'test-results/vip/admin-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/vip/admin-mobile.png', fullPage: true });
  expect(data.unexpected).toEqual([]);
});

test('retains the saved game through catalogue failure and recovery without writing the source', async ({ page }) => {
  const data = await setup(page);
  data.sources[0].windows[0].gameId = channel.gameId;
  data.catalogueDown = true;
  await page.goto('/admin/vip-sources');
  await page.getByRole('button', { name: /Synthetic weekly/ }).click();
  await expect(page.getByText('Game options are unavailable.', { exact: false })).toBeVisible();
  const selected = page.getByRole('combobox', { name: 'Game', exact: true }).locator('option:checked');
  await expect(selected).toContainText('Game ' + channel.gameId);
  data.catalogueDown = false;
  await page.getByRole('button', { name: 'Reload game options' }).click();
  await expect(selected).toHaveText(channel.name);
  expect(data.catalogueReads).toBe(2);
  expect(data.puts).toEqual([]);
  expect(data.unexpected).toEqual([]);
});

test('reconciles a lost save response through a read before allowing any explicit retry', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/admin/vip-sources');
  await page.getByRole('button', { name: /Synthetic weekly/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('Saved despite lost response');
  data.loseResponse = true;
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  const review = page.getByRole('region', { name: 'Review saved changes', exact: true });
  await expect(review).toBeVisible();
  await expect(review).toContainText('Saved despite lost response');
  expect(data.puts).toHaveLength(1);
  expect(data.reads).toBeGreaterThan(1);
  await review.getByRole('button', { name: 'Use saved values' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Saved despite lost response');
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeEnabled();
  expect(data.puts).toHaveLength(1); expect(data.unexpected).toEqual([]);
});

for (const role of ['anonymous', 'member'] as const) {
  test(role + ' cannot make VIP admin requests on direct navigation', async ({ page }) => {
    const data = await setup(page, role);
    await page.goto('/admin/vip-sources');
    await expect(page.getByRole('heading', { name: 'VIP sources', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create source', exact: true })).toHaveCount(0);
    if (role === 'anonymous') await expect(page.getByRole('link', { name: 'Sign in', exact: true }).last()).toBeVisible();
    else await expect(page.getByRole('alert')).toContainText('Administrator');
    expect(data.catalogueReads).toBe(0);
    expect(data.reads).toBe(0); expect(data.puts).toHaveLength(0); expect(data.unexpected).toEqual([]);
  });
}

test('revoked administrator access removes editing controls after a denied save', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/admin/vip-sources');
  await page.getByRole('button', { name: /Synthetic weekly/ }).click();
  data.deny = true;
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check access again', exact: true })).toBeVisible();
  expect(data.puts).toHaveLength(1); expect(data.unexpected).toEqual([]);
});
