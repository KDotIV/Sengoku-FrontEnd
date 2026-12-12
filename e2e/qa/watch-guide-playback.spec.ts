import { expect, test } from '@playwright/test';
import type { ChannelGuide } from '../../src/app/services/watch-guide.models';

// Opt in during an authorized YouTube replay window. No fixture data, credentials,
// third-party images in artifacts, scheduled writes or source activation.
test('plays the current approved YouTube replay at its public guide offset', async ({ page, baseURL }) => {
  const game = process.env['WATCH_GUIDE_REPLAY_GAME'];
  test.skip(!game, 'Requires an approved, currently airing YouTube replay');
  expect(game).toMatch(/^[1-9]\d*$/);
  let current: ChannelGuide | undefined;
  const path = '/junes/api/tv/channels/' + game + '/guide';
  await page.route(baseURL + '/**', route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET') return route.abort();
    if (url.pathname === '/api/user/Session') return route.fulfill({ status: 401, json: {} });
    if (url.pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
  page.on('response', async response => {
    if (response.url() === baseURL + path && response.ok()) current = await response.json();
  });
  await page.goto('/watch-guide');
  await expect.poll(() => current?.kind).toBe('replay');
  const initial = current!;
  expect(initial.replay?.video.provider).toBe('youtube');
  const row = page.locator('[data-game="' + game + '"]');
  await row.click();
  const player = page.locator('app-watch-guide-player');
  await expect(player.getByText('Open on YouTube')).toBeVisible();
  const frame = player.locator('iframe');
  const play = player.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible({ timeout: 25_000 });
  const slot = current!;
  expect(slot.replay?.video.videoId).toBe(initial.replay?.video.videoId);
  expect(new URL((await frame.getAttribute('src'))!).pathname).toBe('/embed/' + slot.replay!.video.videoId);
  await expect(player.getByText('Open on YouTube')).toHaveAttribute('href',
    'https://www.youtube.com/watch?v=' + slot.replay!.video.videoId + '&t=' + slot.offsetSeconds + 's');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(frame).toBeVisible();
  await expect.poll(async () => (await frame.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(200);
  await expect.poll(async () => (await frame.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await expect(frame.contentFrame().locator('video').first()).toBeAttached();
  console.log('Player ready', { time: slot.serverTime, offset: slot.offsetSeconds,
    origin: new URL((await frame.getAttribute('src'))!).origin, mobile: true, fullscreen: true });
  const rejoin = page.waitForResponse(response => response.url() === baseURL + path);
  await player.locator('iframe').evaluate(element => element.setAttribute('data-before-rejoin', 'true'));
  await page.getByRole('button', { name: 'Rejoin schedule' }).click();
  const fresh: ChannelGuide = await (await rejoin).json();
  await expect(frame).not.toHaveAttribute('data-before-rejoin', 'true');
  await expect(play).toBeVisible();
  await expect(player.getByText('Open on YouTube')).toHaveAttribute('href',
    'https://www.youtube.com/watch?v=' + fresh.replay!.video.videoId + '&t=' + fresh.offsetSeconds + 's');
  console.log('Rejoined', { time: fresh.serverTime, offset: fresh.offsetSeconds });
  await play.click();
  const pause = player.getByRole('button', { name: 'Pause', exact: true });
  await expect(pause.or(player.getByRole('button', { name: 'Retry player' }))).toBeVisible({ timeout: 30_000 });
  expect(await pause.isVisible(), await player.innerText()).toBe(true);
  const video = frame.contentFrame().locator('video').first();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThanOrEqual(Math.max(0, fresh.offsetSeconds! - 5));
  const position = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
  expect(position).toBeLessThan(fresh.offsetSeconds! + 30);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(position + 1);
  await pause.click();
  await expect(play).toBeVisible();
  console.log('QA replay', { game, version: fresh.version, serverTime: fresh.serverTime,
    offset: fresh.offsetSeconds, observedSeconds: Math.round(position) });
});
