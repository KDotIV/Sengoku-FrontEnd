import { expect, test } from '@playwright/test';
import type { ChannelGuide } from '../../src/app/services/watch-guide.models';

test.afterEach(async ({ page }) => {
  // A guide poll can still be running when the provider reports an error.
  await page.unrouteAll({ behavior: 'wait' });
});

// Opt in during an authorized YouTube replay window. No fixture data, credentials,
// third-party images in artifacts, scheduled writes or source activation.
test('plays the current approved YouTube replay at its public guide offset', async ({ page, baseURL }) => {
  const game = process.env['WATCH_GUIDE_REPLAY_GAME'];
  test.skip(!game, 'Requires an approved, currently airing YouTube replay');
  expect(game).toMatch(/^[1-9]\d*$/);
  let current: { guide: ChannelGuide; received: number } | undefined;
  // Aggregate only. Provider media URLs and request headers can contain tokens.
  const mediaResponses: Record<string, number> = {};
  const count = (url: string, result: string) => {
    if (new URL(url).hostname.endsWith('.googlevideo.com')) {
      mediaResponses[result] = (mediaResponses[result] ?? 0) + 1;
    }
  };
  page.on('requestfailed', request => count(request.url(), 'failed'));
  page.on('response', response => count(response.url(), response.request().method() + ' ' + response.status()));
  const path = '/junes/api/tv/channels/' + game + '/guide';
  await page.route(baseURL + '/**', async route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET') return route.abort();
    if (url.pathname === '/api/user/Session') return route.fulfill({ status: 401, json: {} });
    if (url.pathname.startsWith('/api/')) return route.abort();
    // Forward the unmodified public response only during the approved replay.
    // Autoplay must never start another game or a newly arrived live broadcast here.
    if (url.pathname.endsWith('/guide')) {
      if (url.pathname !== path || url.search !== '?missedStart=1&corrections=2') return route.abort();
      const response = await route.fetch({ maxRedirects: 0 });
      const received = performance.now();
      if (!response.ok()) return route.abort();
      const guide: ChannelGuide = await response.json();
      if (guide.kind !== 'replay' || guide.replay?.video.provider !== 'youtube' ||
          (current && (current.guide.replay?.video.videoId !== guide.replay.video.videoId ||
            current.guide.replay?.startsAt !== guide.replay.startsAt))) return route.abort();
      current = { guide, received };
      return route.fulfill({ response });
    }
    return route.continue();
  });
  await page.goto('/watch-guide');
  await expect.poll(() => current?.guide.kind).toBe('replay');
  const initial = current!.guide;
  console.log('Junes replay', { game, time: initial.serverTime, offset: initial.offsetSeconds, version: initial.version });
  expect(initial.replay?.video.provider).toBe('youtube');
  const row = page.locator('[data-game="' + game + '"]');
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  const view = page.locator('.stream-view');
  const player = page.locator('app-watch-guide-player');
  const frame = player.locator('iframe');
  const blocked = view.getByRole('status').filter({ hasText: /autoplay was blocked/i });
  const retry = player.getByRole('button', { name: 'Retry player' });
  const video = frame.contentFrame().locator('video').first();
  const clock = () => current!.guide.offsetSeconds! + (performance.now() - current!.received) / 1000;
  async function verifyPlayback(initialStart: boolean) {
    await player.scrollIntoViewIfNeeded();
    // A slow startup also shows Play. Clicking it can restart a pending seek
    // and would incorrectly count a manual recovery as successful autoplay.
    let readyState = 0;
    const status = async () => {
      if (await retry.isVisible()) return 'failed';
      if (await blocked.isVisible()) return 'blocked';
      if (await frame.count()) {
        const sample = await video.evaluate((el: HTMLVideoElement) => ({
          ready: el.readyState, paused: el.paused, ended: el.ended, muted: el.muted
        }), undefined, { timeout: 750 }).catch(() => null);
        if (sample) {
          readyState = Math.max(readyState, sample.ready);
          if (!sample.paused && !sample.ended && sample.ready >= 2) {
            return initialStart && !sample.muted ? 'unexpected sound' : 'playing';
          }
        }
      }
      return 'pending';
    };
    let result = 'pending';
    try {
      await expect.poll(async () => result = await status(), { timeout: 30_000 }).not.toBe('pending');
    } finally {
      console.log('YouTube', { phase: initialStart ? 'muted autoplay' : 'resume',
        result, readyState, mediaResponses });
    }
    expect(result, await view.innerText()).toBe('playing');
    await expect(view.getByText('Open on YouTube')).toHaveCount(0);
    await expect.poll(async () => {
      const position = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
      return Math.abs(position - clock());
    }, { timeout: 25_000 }).toBeLessThanOrEqual(5);
    const position = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(position + 1);
    return position;
  }
  const before = await verifyPlayback(true);
  const slot = current!.guide;
  expect(slot.replay?.video.videoId).toBe(initial.replay?.video.videoId);
  expect(new URL((await frame.getAttribute('src'))!).pathname).toBe('/embed/' + slot.replay!.video.videoId);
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
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(before + 1);
  console.log('Player ready', { time: slot.serverTime, offset: slot.offsetSeconds,
    origin: new URL((await frame.getAttribute('src'))!).origin, mobile: true, fullscreen: true });
  // Use YouTube's own play/pause button. The channel clock continues during a pause.
  const nativeToggle = frame.contentFrame().locator('button.ytp-play-button');
  await frame.hover();
  await nativeToggle.click();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  const paused = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
  const refresh = page.waitForResponse(response => response.url() === baseURL + path);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  const fresh: ChannelGuide = await (await refresh).json();
  await expect.poll(() => clock() - paused).toBeGreaterThan(7);
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  await frame.hover();
  await nativeToggle.click();
  const position = await verifyPlayback(false);
  expect(position).toBeGreaterThan(paused + 5);
  console.log('QA replay', { game, version: fresh.version, serverTime: fresh.serverTime,
    offset: fresh.offsetSeconds, observedSeconds: Math.round(position) });
});
