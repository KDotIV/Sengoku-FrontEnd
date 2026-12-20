import { expect, test } from '@playwright/test';
import type { ChannelGuide, GuideChannel } from '../../src/app/services/watch-guide.models';

function status(guide: ChannelGuide): string {
  if (guide.missedStart?.selection === 'backup-live') return 'Backup live';
  if (guide.missedStart?.selection === 'backup-replay') return 'Backup replay';
  return { empty: 'Standby', live: 'Live', replay: 'Replay', reserved: 'Reserved' }[guide.kind];
}

test('displays the enabled QA channels and current guide states on desktop and mobile', async ({ page, baseURL }) => {
  const catalogue = '/junes/api/tv/channels';
  const guides = new Map<number, ChannelGuide>();
  const unexpected: string[] = [];
  const context = page.context();
  context.on('weberror', error => unexpected.push(error.error().message));
  const popupGuides: string[] = [];
  await context.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname, search } = new URL(request.url());
    if (origin !== baseURL) return route.abort(); // No external players or media in this check.
    if (request.method() === 'GET') {
      if (pathname === '/api/user/Session' && request.frame().page() === page) return route.fulfill({ status: 401, json: {} });
      if (!pathname.startsWith('/api/') && !pathname.startsWith('/junes/')) return route.continue();
      if (pathname === catalogue && !search) return route.continue();
      if (/^\/junes\/api\/tv\/channels\/\d+\/guide$/.test(pathname) && search === '?missedStart=1&corrections=2') {
        if (request.frame().page() !== page) popupGuides.push(pathname);
        return route.continue();
      }
    }
    unexpected.push(pathname);
    return route.abort();
  });
  page.on('response', async response => {
    if (!response.url().endsWith('/guide?missedStart=1&corrections=2')) return;
    if (!response.ok()) {
      console.log('Guide read failed', new URL(response.url()).pathname, response.status());
      return;
    }
    const guide: ChannelGuide = await response.json();
    guides.set(guide.gameId, guide);
  });
  const initial = page.waitForResponse(response => response.url().endsWith(catalogue));
  await page.goto('/watch-guide');
  const response = await initial;
  expect(response.status()).toBe(200);
  const channels: GuideChannel[] = await response.json();
  expect(channels.length).toBeGreaterThan(0);
  await expect.poll(() => guides.size).toBe(channels.length);
  await expect(page.locator('[data-game]')).toHaveCount(channels.length);
  for (const [i, channel] of channels.entries()) {
    const row = page.locator('.lineup .row').nth(i);
    const guide = guides.get(channel.gameId)!;
    expect(guide.gameId).toBe(channel.gameId);
    await expect(row.locator('.channel-name')).toContainText(channel.name);
    await expect(row.locator('[data-game]')).toHaveAttribute('data-game', String(channel.gameId));
    await expect(row.locator('.program small')).toContainText(status(guide));
  }
  console.log('Public guide states', [...guides.values()].map(g => [g.gameId, g.kind, g.version]));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.locator('[data-game]').first().click();
    await expect(page.locator('.stream-identity p')).toHaveText(channels[0].name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.watch-guide').screenshot({ path: `test-results/watch-guide-qa/connected-${width}.png` });
    const size = page.getByRole('slider', { name: 'Stream size' });
    await size.press('End');
    await expect(size).toHaveValue((await size.getAttribute('max'))!);
    const lineup = page.locator('.lineup');
    expect(await lineup.locator('.scrollbox').evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
    await lineup.screenshot({ path: `test-results/watch-guide-qa/lineup-${width}.png` });
    await page.getByRole('button', { name: 'Reset viewing layout' }).click();
  }
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Pop out', exact: true }).click();
  const popup = await opened;
  await expect(popup.locator('.stream-identity p')).toHaveText(channels[0].name);
  await expect(popup.locator('.on-air strong')).toContainText(status(guides.get(channels[0].gameId)!));
  expect(popupGuides).toEqual([catalogue + '/' + channels[0].gameId + '/guide']);
  await expect(page.locator('app-watch-guide-player')).toHaveCount(0);
  await popup.getByRole('button', { name: 'Return to TV_FGC' }).click();
  await expect(page.locator('.stream-identity p')).toHaveText(channels[0].name);
  expect(unexpected).toEqual([]);
});
