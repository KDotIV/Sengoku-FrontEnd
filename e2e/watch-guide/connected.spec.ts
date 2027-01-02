import { expect, Page, test } from '@playwright/test';
import type { ChannelGuide } from '../../src/app/services/watch-guide.models';
import { afterGuide, guideRequest, interceptViewers } from './synthetic-viewers';

const roster = [
  { gameId: 114292, name: 'Avatar Legends: The Fighting Game' },
  { gameId: 73221, name: 'Fatal Fury: City of the Wolves' },
  { gameId: 48548, name: 'Granblue Fantasy Versus: Rising' },
  { gameId: 33945, name: 'Guilty Gear: Strive' },
  { gameId: 107706, name: 'Marvel Tokon: Fighting Souls' },
  { gameId: 43868, name: 'Street Fighter 6' },
  { gameId: 49783, name: 'TEKKEN 8' },
  { gameId: 18, name: 'Ultimate Marvel vs Capcom 3' }
];
const now = '2026-12-12T18:05:00Z';

function empty(gameId: number): ChannelGuide {
  return { gameId, version: 0, kind: 'empty', serverTime: now, publishedAt: null,
    startsAt: null, endsAt: null, slots: [], reservations: [], replay: null,
    live: [], offsetSeconds: null, nextTransitionAt: null };
}
function live(gameId: number): ChannelGuide {
  const expiresAt = '2026-12-12T18:07:00Z';
  const fields = { broadcasterId: null, verifiedAt: now, expiresAt, evidence: 'fixture' };
  return { ...empty(gameId), kind: 'live', nextTransitionAt: expiresAt, live: [
    { ...fields, provider: 'twitch', sessionId: '1001', key: 'fixturechannel', title: 'Top eight' },
    { ...fields, provider: 'youtube', sessionId: 'abcdefghijk', key: 'abcdefghijk', title: 'Side stream' }
  ] };
}
function replay(gameId: number): ChannelGuide {
  const startsAt = '2026-12-12T18:00:00Z', endsAt = '2026-12-12T18:30:00Z';
  const slot = { startsAt, endsAt, video: {
    gameId, tournamentId: 100, provider: 'twitch' as const, videoId: '9000000001', broadcasterId: '900000002',
    durationSeconds: 1800, verifiedAt: '2026-12-12T17:50:00Z', validUntil: '2026-12-12T20:00:00Z',
    available: true, title: 'Invitational finals'
  } };
  return { ...empty(gameId), version: 3, kind: 'replay', startsAt, endsAt: '2026-12-12T19:00:00Z',
    publishedAt: '2026-12-12T17:55:00Z', slots: [slot], replay: slot, offsetSeconds: 300,
    nextTransitionAt: endsAt, reservations: [{ startsAt: endsAt, endsAt: '2026-12-12T19:00:00Z' }] };
}

function youtubeReplay(gameId: number): ChannelGuide {
  const guide = replay(gameId);
  Object.assign(guide.replay!.video, {
    provider: 'youtube', videoId: 'abcdefghijk', broadcasterId: 'UCabcdefghijklmnopqrstuv'
  });
  return guide;
}

async function setup(page: Page) {
  const guides = new Map(roster.map(({ gameId }) => [gameId, empty(gameId)]));
  const data = await interceptViewers(page, 4282, roster, id => guides.get(id));
  return Object.assign(data, { guides });
}

async function popOut(page: Page, gameId: number, initial: 'playing' | 'reserved' = 'playing') {
  const opened = page.context().waitForEvent('page');
  await page.getByRole('button', { name: 'Pop out', exact: true }).click();
  const popup = await opened;
  await expect(popup).toHaveURL(new RegExp(`/watch-guide/popout/${gameId}(?:[?#]|$)`));
  await expect(popup).toHaveTitle('TV_FGC Player | BattleLedger');
  if (initial === 'reserved') await expect(popup.locator('.on-air strong')).toHaveText('Reserved');
  else await expect(popup.locator('app-watch-guide-player iframe')).toHaveAttribute('data-playing', 'true');
  await expect(page.locator('app-watch-guide-player iframe')).toHaveCount(0);
  await expect(popup.getByRole('navigation')).toHaveCount(0);
  await expect(popup.getByRole('slider')).toBeHidden();
  await expect(popup.locator('.lineup')).toHaveCount(0);
  await expect(page.getByRole('slider', { name: 'Stream size' })).toBeHidden();
  await expect(page.getByRole('slider', { name: 'Schedule start time' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play here' })).toBeVisible();
  return popup;
}

async function captureViewer(page: Page, scene: 'countdown' | 'player') {
  const view = page.locator('.stream-view');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await expect(view).toBeVisible();
    if (scene === 'countdown') await expect(view.getByRole('timer')).toBeVisible();
    else await expect(view.locator('iframe')).toHaveAttribute('data-playing', 'true');
    await expect.poll(() => view.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await view.screenshot({ path: `test-results/watch-guide/connected-${scene}-${width}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

test('opens from Home and keeps the real channel roster visible on standby', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/');
  await expect(page.getByRole('navigation').getByText('TV_FGC')).toHaveAttribute('href', '/watch-guide');
  await expect(page.getByRole('heading', { name: 'TV_FGC', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Browse channels' }).click();
  await expect(page).toHaveURL(/\/watch-guide$/);
  await expect(page).toHaveTitle('TV_FGC | BattleLedger');
  await expect(page.locator('.brand-stamp')).toHaveText('TVFGC');
  await expect(page.getByRole('heading', { level: 1, name: 'TV_FGC Channel Guide', exact: true }))
    .toHaveText('CHANNEL GUIDE');
  await expect(page.locator('[data-game]')).toHaveCount(8);
  await expect(page.locator('.stream-view')).toContainText('BROADCAST STANDBY');
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(page.locator('.watch-guide')).not.toContainText(/Fictional|Smash Ultimate|SYNTHETIC/i);
  expect(data.catalogueReads).toBe(1);
  expect(data.reads).toEqual(roster.map(item => item.gameId));
  await page.getByRole('button', { name: 'Live', exact: true }).click();
  await expect(page.locator('[data-game]')).toHaveCount(8);
  const first = page.locator('[data-game="114292"]');
  await first.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('.stream-view')).toContainText('Fatal Fury: City of the Wolves');
  await expect(page.locator('.stream-view iframe')).toHaveCount(0);
  await page.locator('.watch-guide').screenshot({ path: 'test-results/watch-guide/connected-standby.png' });
  expect(data.errors).toEqual([]);
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`keeps the full lineup in page flow when resizing the viewer at ${viewport.width}px`, async ({ page }) => {
    const data = await setup(page);
    data.guides.set(roster[0].gameId, youtubeReplay(roster[0].gameId));
    data.guides.set(18, youtubeReplay(18));
    await page.setViewportSize(viewport);
    await page.goto('/watch-guide');
    const rows = page.locator('.lineup .row');
    const last = rows.last().locator('.program');
    await expect(rows).toHaveCount(roster.length);
    await expect(last).toContainText('Invitational finals');
    await expect(rows.first().locator('.program')).toHaveAttribute('aria-pressed', 'true');
    const slider = page.getByRole('slider', { name: 'Stream size' });
    const divider = page.getByRole('separator', { name: 'Resize TV_FGC stream and lineup' });
    const max = await slider.getAttribute('max');
    for (const key of ['Home', 'End']) {
      await divider.press(key);
      const height = await slider.getAttribute(key === 'Home' ? 'min' : 'max');
      await expect(page.locator('.stream-pane')).toHaveCSS('height', height + 'px');
      await expect(slider).toHaveAttribute('max', max!);
      const box = page.locator('.lineup .scrollbox');
      expect(await box.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
      const bottom = await last.evaluate(el => el.getBoundingClientRect().bottom);
      expect(await page.locator('.guide-footer').evaluate(el => el.getBoundingClientRect().top))
        .toBeGreaterThanOrEqual(bottom);
    }

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(last).toBeInViewport({ ratio: .99 });
    await last.click();
    await expect(last).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.stream-view')).toBeInViewport({ ratio: .99 });
    await expect(page.locator('.stream-view iframe')).toHaveAttribute('data-playing', 'true');
    expect(data.errors).toEqual([]);
  });
}

test('autoplays the first live channel and defers offscreen guides until the lineup is visible', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1440, height: 760 });
  const data = await setup(page);
  const first = roster[0].gameId;
  const last = roster[roster.length - 1].gameId;
  data.guides.set(first, live(first));
  data.guides.set(last, replay(last));
  await page.goto('/watch-guide');

  const frame = page.locator('.stream-view iframe');
  const games = page.locator('.lineup [data-game]');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  await expect(games).toHaveCount(roster.length);
  await expect(games.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(games.first()).not.toBeInViewport();
  // Give the full discovery queue time to drain if it incorrectly kept running.
  await page.clock.runFor(3500);
  expect(data.reads).toEqual([first]);

  await page.locator('.lineup .scrollbox').scrollIntoViewIfNeeded();
  await expect(games.first()).toBeInViewport();
  await expect(games.last()).toBeInViewport();
  await expect(games.last()).toContainText('Invitational finals');
  await expect.poll(() => [...data.reads].sort((a, b) => a - b))
    .toEqual(roster.map(game => game.gameId).sort((a, b) => a - b));
  expect(data.catalogueReads).toBe(1);
  await expect(games.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  expect(data.errors).toEqual([]);
});

test('waits out a guide 429 and recovers only the selected and newly visible channels', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1440, height: 760 });
  const data = await setup(page);
  data.guides.set(18, youtubeReplay(18));
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  const first = page.locator('[data-game="114292"]');
  await expect(first).not.toBeInViewport();
  const initial = roster.map(item => item.gameId);
  expect(data.reads).toEqual(initial);
  let rejected = 0;
  await page.route(guideRequest(18), route => {
    rejected++;
    return route.fulfill({ status: 429, headers: { 'Retry-After': '10' }, json: {} });
  });
  const reconnect = () => page.evaluate(() => {
    for (let i = 0; i < 10; i++) window.dispatchEvent(new Event('online'));
  });
  await reconnect();
  await expect(page.getByRole('status').filter({ hasText: 'Too many requests' })).toBeVisible();
  await expect(frame).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry channel' })).toHaveCount(0);
  await expect.poll(() => data.catalogueReads).toBe(2);
  await reconnect();
  await page.clock.fastForward(7000);
  expect(rejected).toBe(1);
  expect(data.reads).toEqual(initial);
  await page.unroute(guideRequest(18));
  data.guides.set(18, { ...live(18), version: 3, serverTime: '2026-12-12T18:05:30Z' });
  await page.clock.fastForward(3000);
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await expect(page.getByText(/Too many requests/)).toHaveCount(0);
  expect(data.reads).toEqual([...initial, 18]);
  expect(data.catalogueReads).toBe(2);
  await first.scrollIntoViewIfNeeded();
  await expect.poll(() => data.reads.filter(id => id === 114292).length).toBe(2);
  const resumed = data.reads.slice(initial.length);
  expect(new Set(resumed).size).toBe(resumed.length);
  expect(data.catalogueReads).toBe(2);
  expect(data.errors).toEqual([]);
});

test('moves only the selected channel to a pop-out and rejoins the current replay on return', async ({ page }) => {
  const data = await setup(page);
  const fixture = youtubeReplay(18);
  data.guides.set(49783, live(49783));
  data.guides.set(18, fixture);
  await page.goto('/watch-guide');
  const inline = page.locator('app-watch-guide-player iframe');
  await expect(inline).toHaveAttribute('data-media', 'fixturechannel');
  await page.locator('[data-game="18"]').click();
  await expect(inline).toHaveAttribute('data-playing', 'true');
  await expect(inline).toHaveAttribute('data-muted', 'false');

  data.guides.set(18, { ...fixture, serverTime: '2026-12-12T18:05:30Z', offsetSeconds: 330 });
  const popup = await popOut(page, 18);
  const player = popup.locator('app-watch-guide-player iframe');
  await expect(player).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(player).toHaveAttribute('data-position', /^33[0-4]$/);
  await expect(player).toHaveAttribute('data-muted', 'false');
  await expect(popup.locator('.channel-number b')).toHaveText('08');
  await popup.setViewportSize({ width: 720, height: 530 });
  expect(await popup.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  await popup.screenshot({ path: 'test-results/watch-guide/player-popout.png' });
  await page.locator('.watch-guide').screenshot({ path: 'test-results/watch-guide/guide-detached.png' });
  expect(data.popupReads).toEqual([18]);
  await popup.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(player).toHaveAttribute('data-muted', 'true');

  data.guides.set(18, { ...fixture, serverTime: '2026-12-12T18:06:30Z', offsetSeconds: 390 });
  const closed = popup.waitForEvent('close');
  await popup.getByRole('button', { name: 'Return to TV_FGC', exact: true }).click();
  await closed;
  await expect(inline).toHaveAttribute('data-playing', 'true');
  await expect(inline).toHaveAttribute('data-muted', 'true');
  await expect(inline).toHaveAttribute('data-position', /^39[0-4]$/);
  await expect(page.locator('[data-game="18"]')).toHaveAttribute('aria-pressed', 'true');
  expect(data.errors).toEqual([]);
});

test('recovers the chosen live broadcast when the viewer closes the pop-out window', async ({ page }) => {
  const data = await setup(page);
  data.guides.set(49783, live(49783));
  await page.goto('/watch-guide');
  const inline = page.locator('app-watch-guide-player iframe');
  await expect(inline).toHaveAttribute('data-media', 'fixturechannel');
  await page.getByRole('combobox', { name: 'Choose live broadcast' }).selectOption('1');
  await expect(inline).toHaveAttribute('data-media', 'abcdefghijk');
  const popup = await popOut(page, 49783);
  await expect(popup.locator('app-watch-guide-player iframe')).toHaveAttribute('data-media', 'abcdefghijk');
  await popup.close();
  await expect(inline).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(inline).toHaveAttribute('data-playing', 'true');
  expect(data.errors).toEqual([]);
});

test('keeps the existing player and explains how to recover when pop-ups are blocked', async ({ page }) => {
  const data = await setup(page);
  data.guides.set(18, replay(18));
  await page.addInitScript(() => { window.open = () => null; });
  await page.goto('/watch-guide');
  const frame = page.locator('app-watch-guide-player iframe');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await frame.evaluate(el => el.dataset['original'] = 'yes');
  await page.getByRole('button', { name: 'Pop out', exact: true }).click();
  await expect(page.getByText('Allow pop-ups for BattleLedger and try again.')).toBeVisible();
  await expect(frame).toHaveAttribute('data-original', 'yes');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  expect(data.popupReads).toEqual([]);
  expect(data.errors).toEqual([]);
});

test('keeps only the visible pop-out tuned, rechecks hidden playback and closes on navigation', async ({ page }) => {
  const data = await setup(page);
  data.guides.set(18, youtubeReplay(18));
  await page.goto('/watch-guide');
  await expect(page.locator('.stream-view iframe')).toHaveAttribute('data-playing', 'true');
  const popup = await popOut(page, 18);
  const frame = popup.locator('.stream-view iframe');
  const visibility = (target: Page, hidden: boolean) => target.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await visibility(page, true);
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await visibility(popup, true);
  await expect(frame).toHaveCount(0);
  data.guides.set(18, { ...live(18), version: 3, serverTime: '2026-12-12T18:05:30Z' });
  await visibility(popup, false);
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await visibility(page, false);
  await expect(page.locator('[data-game="18"]')).toContainText('Top eight');
  await expect(page.locator('.stream-view iframe')).toHaveCount(0);
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect.poll(() => popup.isClosed()).toBe(true);
  expect(data.errors).toEqual([]);
});

test('keeps recovery controls reachable in the pop-out and brings playback back on channel change', async ({ page }) => {
  const data = await setup(page);
  data.guides.set(49783, live(49783));
  data.guides.set(18, youtubeReplay(18));
  await page.goto('/watch-guide');
  await expect(page.locator('.stream-view iframe')).toHaveAttribute('data-playing', 'true');
  const popup = await popOut(page, 49783);
  await popup.setViewportSize({ width: 390, height: 450 });
  await expect(popup.getByText('Open on Twitch')).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Return to TV_FGC' })).toBeInViewport();
  await popup.setViewportSize({ width: 400, height: 450 });
  await expect(popup.locator('.stream-view iframe')).toHaveAttribute('data-playing', 'true');
  await popup.setViewportSize({ width: 720, height: 530 });
  await expect(popup.locator('.stream-view iframe')).toHaveAttribute('data-playing', 'true');
  data.rosterError = true;
  await popup.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(popup.getByRole('button', { name: 'Retry channels' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Schedule', exact: true })).toBeInViewport({ ratio: .99 });
  data.rosterError = false;
  await popup.getByRole('button', { name: 'Retry channels' }).click();
  await expect(popup.getByRole('button', { name: 'Retry channels' })).toHaveCount(0);
  await page.locator('[data-game="18"]').click();
  await expect.poll(() => popup.isClosed()).toBe(true);
  await expect(page.locator('.stream-view iframe')).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(page.locator('.stream-view iframe')).toHaveAttribute('data-playing', 'true');
  expect(data.errors).toEqual([]);
});

test.describe('phone layout', () => {
  test.use({ hasTouch: true, isMobile: process.env['WATCH_GUIDE_BROWSER'] !== 'firefox', deviceScaleFactor: 3 });

  test('keeps a mobile Twitch replay mounted across resizing and expansion without native fullscreen', async ({ page }) => {
    const data = await setup(page);
    data.guides.set(114292, replay(114292));
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }));
    await page.goto('/watch-guide');
    const view = page.locator('.stream-view');
    const frame = view.locator('iframe');
    await view.scrollIntoViewIfNeeded();
    await expect(frame).toHaveAttribute('data-playing', 'true');
    await expect(frame).toHaveAttribute('data-attempts', 'muted');
    await frame.evaluate(el => el.dataset['original'] = 'yes');
    await view.screenshot({ path: 'test-results/watch-guide/mobile-twitch-402.png', scale: 'css' });
    const divider = page.getByRole('separator', { name: 'Resize TV_FGC stream and lineup' });
    for (const viewport of [{ width: 402, height: 874 }, { width: 400, height: 640 }]) {
      await page.setViewportSize(viewport);
      for (const key of ['Home', 'End']) {
        await divider.press(key);
        await expect(frame).toHaveCSS('width', viewport.width + 'px');
        expect((await frame.boundingBox())!.height).toBeGreaterThanOrEqual(300);
        await expect(frame).toHaveAttribute('data-original', 'yes');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    }
    await view.getByRole('button', { name: 'Expand', exact: true }).click();
    await expect(view).toHaveClass(/expanded/);
    await expect(frame).toBeInViewport({ ratio: .99 });
    // The page stays mounted behind the viewer, but focus cannot move there.
    const backgroundLink = page.locator('app-root > header nav a').first();
    await backgroundLink.evaluate(link => link.focus({ preventScroll: true }));
    await expect(backgroundLink).not.toBeFocused();
    await view.getByRole('button', { name: 'Schedule', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Invitational finals');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(view.getByRole('button', { name: 'Exit expanded view' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(view).not.toHaveClass(/expanded/);
    await backgroundLink.evaluate(link => link.focus({ preventScroll: true }));
    await expect(backgroundLink).toBeFocused();
    await expect(frame).toHaveAttribute('data-original', 'yes');
    await expect(frame).toHaveAttribute('data-playing', 'true');
    await expect(view.locator('.fullscreen-message')).toHaveCount(0);
    expect(data.reads.filter(id => id === 114292)).toHaveLength(1);
    expect(data.errors).toEqual([]);
  });

  test('starts mobile Twitch live after rotation and expands if fullscreen is rejected', async ({ page }) => {
    const data = await setup(page);
    data.guides.set(114292, live(114292));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      Object.defineProperty(document, 'fullscreenEnabled', { value: true });
      Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
        value: () => Promise.reject(new DOMException('Synthetic fullscreen denial', 'NotAllowedError'))
      });
    });
    await page.goto('/watch-guide');
    const view = page.locator('.stream-view');
    const frame = view.locator('iframe');
    await expect(view).toContainText('Rotate');
    await expect(view.getByRole('link', { name: 'Open on Twitch' })).toHaveAttribute('href', 'https://www.twitch.tv/fixturechannel');
    await expect(frame).toHaveCount(0);
    await view.scrollIntoViewIfNeeded();
    await view.screenshot({ path: 'test-results/watch-guide/mobile-rotate-390.png', scale: 'css' });
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
    await expect(frame).toHaveAttribute('data-playing', 'true');
    await view.getByRole('button', { name: 'Fullscreen', exact: true }).click();
    await expect(view).toHaveClass(/expanded/);
    await view.screenshot({ path: 'test-results/watch-guide/mobile-expanded-844.png', scale: 'css' });
    expect((await frame.boundingBox())!.height).toBeGreaterThanOrEqual(300);
    await expect(view.locator('.fullscreen-message')).toHaveCount(0);
    await view.getByRole('button', { name: 'Exit expanded view' }).click();
    await expect(view).not.toHaveClass(/expanded/);
    await expect(frame).toBeInViewport({ ratio: .99 });
    await expect(frame).toHaveAttribute('data-playing', 'true');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(view).toContainText('Rotate to watch');
    await view.getByRole('combobox', { name: 'Choose live broadcast' }).selectOption('1');
    await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
    await expect(frame).toHaveAttribute('data-playing', 'true');
    await expect(view.locator('iframe')).toHaveCount(1);
    await expect(view).not.toContainText('Rotate to watch');
    expect(data.errors).toEqual([]);
  });

  test('keeps YouTube usable at the smallest mobile split when autoplay needs a tap', async ({ page }) => {
    const data = await setup(page);
    data.guides.set(114292, youtubeReplay(114292));
    await page.setViewportSize({ width: 375, height: 667 });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.dataset['block'] = 'all';
    }));
    await page.goto('/watch-guide');
    const view = page.locator('.stream-view');
    const frame = view.locator('iframe');
    await page.getByRole('separator', { name: 'Resize TV_FGC stream and lineup' }).press('Home');
    await view.scrollIntoViewIfNeeded();
    const play = view.getByRole('button', { name: 'Play', exact: true });
    await expect(play).toBeInViewport();
    await view.screenshot({ path: 'test-results/watch-guide/mobile-youtube-375.png', scale: 'css' });
    const size = (await frame.boundingBox())!;
    expect(size.width).toBeGreaterThanOrEqual(200);
    expect(size.height).toBeGreaterThanOrEqual(200);
    await page.locator('html').evaluate(el => delete el.dataset['block']);
    await play.tap();
    await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
    await expect(frame).toHaveAttribute('data-playing', 'true');
    expect(data.errors).toEqual([]);
  });
});

test('autoplays a replay muted, enables sound on channel selection and stops for a reservation', async ({ page }) => {
  const data = await setup(page);
  const fixture = replay(18);
  data.guides.set(18, fixture);
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveAttribute('data-media', 'v9000000001');
  await expect(frame).toHaveAttribute('data-time', '0h5m0s');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  const view = page.locator('.stream-view');
  await expect(view.getByRole('button', { name: /^(Pause|Play|Rejoin schedule)$/ })).toHaveCount(0);
  await expect(view.getByRole('link', { name: 'Open on Twitch' })).toHaveCount(0);
  await expect(view.locator('.now-controls').getByRole('button', { name: 'Unmute' })).toBeVisible();
  await page.locator('[data-game="18"]').click();
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-muted', 'false');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await page.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Reserved window');
  await page.keyboard.press('Escape');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole('button', { name: 'Exit fullscreen' }).click();
  await page.getByRole('separator', { name: 'Resize TV_FGC stream and lineup' }).press('Home');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  expect((await frame.boundingBox())!.height).toBeGreaterThanOrEqual(300);
  await expect(page.getByText('Open on Twitch')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset viewing layout' }).click();
  await expect(frame).toHaveCount(1);
  data.guides.set(18, { ...fixture, serverTime: fixture.reservations[0].startsAt,
    kind: 'reserved', replay: null, offsetSeconds: null, nextTransitionAt: fixture.endsAt });
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('.stream-view')).toContainText('RESERVED WINDOW');
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(frame).toHaveCount(0);
  expect(data.errors).toEqual([]);
});

test('switches eligible streams, separates player denial from guide failures and recovers', async ({ page }) => {
  const data = await setup(page);
  data.guides.set(49783, live(49783));
  data.guides.delete(33945);
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveCount(1);
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  const choose = page.getByRole('combobox', { name: 'Choose live broadcast' });
  await choose.selectOption('1');
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(frame).toHaveAttribute('data-attempts', 'audible');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await frame.dispatchEvent('synthetic-denial');
  await expect(page.getByRole('button', { name: 'Retry player' })).toBeVisible();
  await expect(page.getByText('Open on YouTube')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abcdefghijk');
  await choose.selectOption('0');
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await page.locator('[data-game="33945"]').click();
  await expect(frame).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry channel' })).toBeVisible();
  data.guides.set(33945, replay(33945));
  await page.getByRole('button', { name: 'Retry channel' }).click();
  await expect(frame).toHaveAttribute('data-time', '0h5m0s');
  expect(data.errors).toEqual([]);
});

test('falls back from sound to muted playback and offers Play if the browser blocks both', async ({ page }) => {
  const data = await setup(page);
  data.guides.set(49783, live(49783));
  data.guides.set(18, youtubeReplay(18));
  data.guides.set(33945, replay(33945));
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await page.locator('html').evaluate(el => el.dataset['block'] = 'sound');
  await page.locator('[data-game="18"]').click();
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-attempts', 'audible,muted');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await page.locator('html').evaluate(el => el.dataset['block'] = 'all');
  await page.locator('[data-game="33945"]').click();
  await expect(frame).toHaveAttribute('data-media', 'v9000000001');
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-attempts', 'audible,muted');
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible();
  await expect(page.locator('.stream-view').getByRole('status')).toContainText('Autoplay was blocked');
  await expect(page.getByRole('link', { name: 'Open on Twitch' })).toBeVisible();
  await page.locator('html').evaluate(el => delete el.dataset['block']);
  await play.click();
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await expect(play).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open on Twitch' })).toHaveCount(0);
  expect(data.errors).toEqual([]);
});

test('waits for player visibility and joins the moving Junes clock on autoplay and resume', async ({ page }) => {
  await page.clock.install({ time: new Date('2030-01-01T00:00:00Z') });
  const data = await setup(page);
  data.guides.set(18, youtubeReplay(18));
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.id = 'offscreen';
      style.textContent = 'app-watch-guide-player { transform: translateY(200vh) }';
      document.head.appendChild(style);
    });
  });
  await page.goto('/watch-guide');
  const player = page.locator('app-watch-guide-player');
  const frame = player.locator('iframe');
  await expect(player).toBeAttached();
  await expect(player).not.toBeInViewport();
  await page.clock.fastForward(7_000);
  await expect(player.locator('iframe[data-attempts]')).toHaveCount(0);
  await page.locator('#offscreen').evaluate(el => el.remove());
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  const target = async () => Number(await frame.getAttribute('data-position'));
  await expect.poll(target).toBeGreaterThanOrEqual(307);
  expect(await target()).toBeLessThan(312);
  await frame.dispatchEvent('synthetic-pause');
  await page.clock.fastForward(8_000);
  await expect(frame).toHaveAttribute('data-playing', 'false');
  await frame.dispatchEvent('synthetic-resume');
  await expect.poll(target).toBeGreaterThanOrEqual(315);
  expect(await target()).toBeLessThan(320);
  expect(data.errors).toEqual([]);
});

function liveWindow(reservation: ChannelGuide['reservations'][number]) {
  return {
    ...reservation, kind: 'plannedLive' as const, title: 'Tournament coverage',
    airingId: '00000001-0001-4000-8000-000000000001', programId: '00000001-0002-4000-8000-000000000002'
  };
}

test.describe('Schedule adjustments', () => {
  test.use({ timezoneId: 'UTC', locale: 'en-US' });

  test('both open players follow a moved start and an extended live end at one guide version', async ({ page, context }) => {
    await context.clock.install();
    const data = await setup(page);
    const gameId = 49783;
    data.channels = roster.filter(game => game.gameId === gameId);
    const recording = youtubeReplay(gameId);
    const source = recording.replay!;
    const stamp = (seconds: number) => new Date(Date.parse(now) + seconds * 1000).toISOString();
    const original = { startsAt: stamp(50), endsAt: stamp(100) };
    const moved = { startsAt: stamp(350), endsAt: stamp(400) };
    const extended = { ...moved, endsAt: stamp(460) };
    const { airingId, programId, title } = liveWindow(original);
    const move = { gameId, airingId, programId, version: 2,
      originalStartsAt: original.startsAt, originalEndsAt: original.endsAt, ...moved };
    const extend = { gameId, airingId, programId, version: 5,
      originalStartsAt: moved.startsAt, originalEndsAt: moved.endsAt, ...extended };
    const before = (seconds: number): ChannelGuide => {
      const bounds = seconds ? moved : original;
      const first = { ...source, sourceStartsAt: source.startsAt, endsAt: bounds.startsAt };
      const last = { ...source, sourceStartsAt: source.startsAt, startsAt: bounds.endsAt };
      return { ...recording, serverTime: stamp(seconds), slots: [first, last], replay: first, offsetSeconds: 300 + seconds,
        liveWindow: liveWindow(bounds), nextTransitionAt: bounds.startsAt, corrections: seconds ? [move] : [] };
    };
    const owner = { ...live(gameId).live[0], broadcasterId: '101', evidence: 'curated',
      verifiedAt: moved.startsAt, expiresAt: stamp(500) };
    const coverage = (seconds: number): ChannelGuide => {
      const bounds = seconds === 350 ? moved : extended;
      return { ...empty(gameId), ...bounds, serverTime: stamp(seconds), version: recording.version,
        publishedAt: recording.publishedAt, reservations: [bounds], liveWindow: liveWindow(bounds),
        kind: 'live', live: [owner], nextTransitionAt: bounds.endsAt, corrections: seconds === 350 ? [move] : [move, extend] };
    };

    // The built-in detach button intentionally closes the inline player. Open the compact URL
    // independently, so both surfaces have their own running player before the first edit.
    const compact = await context.newPage();
    const both = (check: (target: Page) => Promise<void>) => Promise.all([page, compact].map(check));
    const frame = (target: Page) => target.locator('.stream-view iframe');
    data.guides.set(gameId, before(0));
    await Promise.all([page.goto('/watch-guide'), compact.goto('/watch-guide/popout/' + gameId)]);
    await both(async target => {
      await expect(frame(target)).toHaveAttribute('data-media', source.video.videoId);
      await expect(frame(target)).toHaveAttribute('data-playing', 'true');
      await frame(target).evaluate(el => el.dataset['mounted'] = 'first');
    });
    const slot = page.locator('.track .slot.planned');
    await expect(slot).toHaveAttribute('data-start', String(Date.parse(original.startsAt)));

    // Advance the shared browser clock to normal polls and exclusive boundaries.
    // No page reload, extra read, or online event should be needed for the changes.
    let expectedReads = 1;
    const advance = async (seconds: number, guide: ChannelGuide) => {
      data.guides.set(gameId, guide);
      const received = both(target => afterGuide(target, gameId));
      await context.clock.fastForward(seconds * 1000);
      await received;
      expectedReads++;
      expect(data.reads).toHaveLength(expectedReads);
      expect(data.popupReads).toHaveLength(expectedReads);
    };
    const crossObsoleteBoundary = async (marker: string) => {
      await context.clock.fastForward(21_000);
      await both(async target => {
        await expect(frame(target)).toHaveAttribute('data-mounted', marker);
        await expect(frame(target)).toHaveAttribute('data-attempts', 'muted');
        await expect(frame(target)).toHaveAttribute('data-playing', 'true');
      });
      expect(data.reads).toHaveLength(expectedReads);
      expect(data.popupReads).toHaveLength(expectedReads);
    };
    await advance(30, before(30));
    await expect(slot).toHaveAttribute('data-start', String(Date.parse(moved.startsAt)));
    await both(async target => {
      await target.locator('.stream-view').getByRole('button', { name: 'Schedule', exact: true }).click();
      const scheduled = target.getByRole('dialog').locator('article.planned');
      await expect(scheduled).toContainText(title);
      await expect(scheduled).toContainText(/6:10.*6:11/);
      await target.keyboard.press('Escape');
    });
    await crossObsoleteBoundary('first'); // +51s, past the old +50s start.
    await advance(9, before(60));
    for (let t = 90; t <= 330; t += 30) await advance(30, before(t));
    await both(async target => { await expect(frame(target)).toHaveAttribute('data-mounted', 'first'); });

    await advance(20, coverage(350));
    await both(async target => {
      await expect(target.locator('.stream-identity h2')).toHaveText(title);
      await expect(frame(target)).toHaveAttribute('data-media', owner.key);
      await expect(frame(target)).toHaveAttribute('data-playing', 'true');
      await frame(target).evaluate(el => el.dataset['mounted'] = 'live');
    });
    await advance(30, coverage(380));
    await both(async target => {
      await expect(target.locator('.on-air .time')).toHaveAttribute('title', /6:10.*6:12/);
      await expect(frame(target)).not.toHaveAttribute('data-position', /.+/);
    });
    await crossObsoleteBoundary('live'); // +401s, past the former +400s end.
    await advance(9, { ...coverage(410), operatorHalted: true, publishedAt: null, kind: 'reserved', live: [] });
    await both(async target => {
      await expect(target.locator('.stream-identity h2')).toHaveText(title);
      await expect(frame(target)).toHaveCount(0);
    });
    await advance(30, coverage(440));
    await both(async target => { await expect(frame(target)).toHaveAttribute('data-media', owner.key); });
    const clipped = { ...source, sourceStartsAt: source.startsAt, startsAt: extended.endsAt };
    await advance(20, { ...recording, serverTime: extended.endsAt, replay: clipped, slots: [clipped],
      offsetSeconds: 760, corrections: [] });
    await both(async target => {
      await expect(frame(target)).toHaveAttribute('data-media', source.video.videoId);
      await expect(frame(target)).toHaveAttribute('data-position', /^76[0-4]$/);
      await expect(frame(target)).toHaveAttribute('data-playing', 'true');
    });
    await expect(slot).toHaveCount(0);
    expect(data.errors).toEqual([]);
  });
});

for (const { gameId, detached, title } of [
  { gameId: 114292, detached: false, title: '架空大会 第３回・決勝' },
  { gameId: 49783, detached: true, title: '가상 대회 한일 교류전 · 日韓交流戦' }
]) {
  test(`holds game ${gameId} for its live owner during a same-version outage${detached ? ' in a pop-out' : ''}`, async ({ page }) => {
    const data = await setup(page);
    const reservation = { startsAt: '2026-12-12T18:00:00Z', endsAt: '2026-12-12T19:00:00Z' };
    const reserved: ChannelGuide = {
      ...empty(gameId), ...reservation, version: 3, publishedAt: '2026-12-12T17:55:00Z',
      reservations: [reservation], liveWindow: { ...liveWindow(reservation), title },
      kind: 'reserved', nextTransitionAt: reservation.endsAt
    };
    const owner = { ...live(gameId).live[detached ? 1 : 0], title };
    const onAir: ChannelGuide = { ...reserved, kind: 'live', live: [owner], nextTransitionAt: owner.expiresAt };
    data.guides.set(gameId, onAir);
    // A playable recording on a different channel must never fill this reservation.
    data.guides.set(18, replay(18));
    await page.goto('/watch-guide');
    const selected = page.locator(`[data-game="${gameId}"]`);
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.stream-identity h2')).toHaveText(title);
    await expect(page.locator('.track .slot strong').filter({ hasText: title })).toHaveCount(1);
    const viewer = detached ? await popOut(page, gameId) : page;
    const stream = viewer.locator('.stream-view');
    const frame = stream.locator('iframe');
    const checkOwner = async () => {
      await expect(stream.locator('.stream-identity h2')).toHaveText(owner.title);
      await expect(stream.locator('.on-air strong')).toHaveText(detached ? 'Live · YouTube' : 'Live · Twitch');
      await expect(frame).toHaveCount(1);
      await expect(frame).toHaveAttribute('data-media', owner.key);
      await expect(frame).toHaveAttribute('data-playing', 'true');
      await expect(frame).toHaveAttribute('data-muted', 'true');
      await expect(stream.locator('select')).toHaveCount(0);
    };
    await checkOwner();
    const refresh = async (guide: ChannelGuide) => {
      data.guides.set(gameId, guide);
      await viewer.evaluate(() => window.dispatchEvent(new Event('online')));
    };
    await refresh({ ...reserved, serverTime: '2026-12-12T18:05:30Z' });
    await expect(stream.locator('.on-air strong')).toHaveText('Reserved');
    await expect(stream.locator('.stream-identity h2')).toHaveText(owner.title);
    await expect(stream.locator('app-watch-guide-player, iframe, select, a, [role="timer"]')).toHaveCount(0);
    await expect(stream).not.toContainText(/Invitational finals|Replay/i);
    await stream.getByRole('button', { name: 'Schedule', exact: true }).click();
    const details = viewer.getByRole('dialog');
    await expect(details).toContainText(/reserved/i);
    await expect(details).toContainText(owner.title);
    await expect(details).not.toContainText(/Invitational finals|Backup replay/i);
    await viewer.keyboard.press('Escape');
    await refresh({ ...onAir, serverTime: '2026-12-12T18:06:00Z' });
    await checkOwner();
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    if (detached) {
      await expect(page.locator('.stream-view iframe')).toHaveCount(0);
      expect(data.popupReads).toEqual([gameId, gameId, gameId]);
      await viewer.close();
    }
    expect(data.errors).toEqual([]);
  });
}

for (const detached of [false, true]) {
  test(`follows missed-start revisions at one guide version in the ${detached ? 'pop-out and handback' : 'main viewer and reload'}`, async ({ page }) => {
    const data = await setup(page);
    data.channels = [roster[0]];
    const { gameId } = roster[0];
    const reservation = { startsAt: '2026-12-12T18:00:00Z', endsAt: '2026-12-12T19:00:00Z' };
    const windowSlot = liveWindow(reservation);
    const miss = { airingId: windowSlot.airingId, since: '2026-12-12T18:05:05Z' };
    const recording = youtubeReplay(gameId);
    const reserved: ChannelGuide = {
      ...empty(gameId), ...reservation, version: recording.version, publishedAt: recording.publishedAt,
      reservations: [reservation], liveWindow: windowSlot, kind: 'reserved', nextTransitionAt: reservation.endsAt
    };
    const replaySlot = { ...recording.replay!, sourceStartsAt: recording.replay!.startsAt, startsAt: miss.since };
    const replayBackup: ChannelGuide = {
      ...reserved, kind: 'replay', serverTime: '2026-12-12T18:05:15Z', offsetSeconds: 315,
      startsAt: replaySlot.startsAt, endsAt: replaySlot.endsAt, nextTransitionAt: replaySlot.endsAt,
      reservations: [], slots: [replaySlot], replay: replaySlot,
      missedStart: { ...miss, revision: 1, selection: 'backup-replay' }
    };
    const alternate = { ...live(gameId).live[0], title: 'Alternate tournament', evidence: 'startgg-active-set',
      broadcasterId: '12345', verifiedAt: '2026-12-12T18:05:20Z' };
    const liveBackup: ChannelGuide = {
      ...reserved, kind: 'live', serverTime: '2026-12-12T18:05:25Z', nextTransitionAt: alternate.expiresAt,
      live: [alternate], missedStart: { ...miss, revision: 2, selection: 'backup-live' }
    };
    const original = { ...alternate, title: windowSlot.title, broadcasterId: '67890', key: 'originalchannel', sessionId: '1002' };
    const reclaim: ChannelGuide = {
      ...liveBackup, serverTime: '2026-12-12T18:05:45Z', live: [original],
      missedStart: { ...miss, revision: 3, selection: 'original' }
    };
    data.guides.set(gameId, reserved);
    await page.goto('/watch-guide');
    await expect(page.locator('.on-air strong')).toHaveText('Reserved');
    data.guides.set(gameId, { ...reserved, serverTime: '2026-12-12T18:05:02Z' });
    const viewer = detached ? await popOut(page, gameId, 'reserved') : page;
    const stream = viewer.locator('.stream-view');
    const frame = stream.locator('iframe');
    const heading = stream.locator('.stream-identity h2');
    const reads = detached ? data.popupReads : data.reads;
    expect(reads).toEqual([gameId]);
    const refresh = async (guide: ChannelGuide) => {
      const count = reads.length;
      data.guides.set(gameId, guide);
      const rendered = afterGuide(viewer, gameId);
      await viewer.evaluate(() => window.dispatchEvent(new Event('online')));
      await rendered;
      expect(reads).toHaveLength(count + 1);
    };
    const standby = async (target: Page) => {
      await expect(target.locator('.on-air strong')).toHaveText('Reserved');
      await expect(target.locator('.stream-identity h2')).toHaveText(windowSlot.title);
      await expect(target.locator('.stream-view :is(iframe, a, select, [role="timer"])')).toHaveCount(0);
    };
    const playing = async (title: string, id: string) => {
      await expect(heading).toHaveText(title);
      await expect(frame).toHaveCount(1);
      await expect(frame).toHaveAttribute('data-media', id);
      await expect(frame).toHaveAttribute('data-playing', 'true');
      await expect(frame).toHaveAttribute('data-muted', 'true');
      if (detached) await expect(page.locator('.stream-view iframe')).toHaveCount(0);
    };
    await standby(viewer);
    await refresh(replayBackup);
    await playing(replaySlot.video.title, replaySlot.video.videoId);
    await expect(stream.locator('.on-air strong')).toHaveText('Backup replay · YouTube');
    // Ten seconds after authorization, join 315 seconds into the underlying recording.
    await expect(frame).toHaveAttribute('data-position', /^31[5-9]$/);
    await refresh(liveBackup);
    await playing(alternate.title, alternate.key);
    await expect(stream.locator('.on-air strong')).toHaveText('Backup live · Twitch');
    await expect(frame).not.toHaveAttribute('data-position', /.+/);
    if (!detached) {
      await expect(page.locator('.track .slot.planned strong')).toHaveText(windowSlot.title);
      await expect(page.locator('.track .confirmed')).toHaveCount(0);
    }
    await stream.getByRole('button', { name: 'Schedule', exact: true }).click();
    const details = viewer.getByRole('dialog');
    await expect(details).toContainText(windowSlot.title);
    await expect(details).toContainText(alternate.title);
    await viewer.keyboard.press('Escape');
    await refresh({ ...reserved, serverTime: '2026-12-12T18:05:30Z',
      missedStart: { ...miss, revision: 2, selection: 'standby' } });
    await standby(viewer);
    // A newer clock cannot reopen recording eligibility after the live backup is pinned.
    await refresh({ ...replayBackup, serverTime: '2026-12-12T18:05:35Z', offsetSeconds: 335 });
    await standby(viewer);
    await refresh({ ...liveBackup, serverTime: '2026-12-12T18:05:40Z' });
    await playing(alternate.title, alternate.key);
    await refresh(reclaim);
    await playing(original.title, original.key);
    await expect(stream.locator('.on-air strong')).toHaveText('Live · Twitch');
    expect(reads).toHaveLength(7);

    // A fresh parent read or reload must remember the highest revision, even if
    // the popup was the only surface that observed the original's return.
    data.guides.set(gameId, { ...liveBackup, serverTime: '2026-12-12T18:05:50Z' });
    const returned = afterGuide(page, gameId);
    if (detached) {
      const closed = viewer.waitForEvent('close');
      await viewer.getByRole('button', { name: 'Return to TV_FGC', exact: true }).click();
      await closed;
    } else await page.reload();
    await returned;
    expect(data.reads).toHaveLength(detached ? 2 : 8);
    await standby(page);
    if (!detached) {
      await refresh({ ...reclaim, serverTime: '2026-12-12T18:05:55Z', missedStart: undefined });
      await standby(page);
      await refresh({ ...reclaim, serverTime: '2026-12-12T18:06:00Z' });
      await playing(original.title, original.key);
    }
    expect(data.errors).toEqual([]);
  });
}

test('keeps one player through same-version commentary, a live break and timed replay rejoin', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 760 });
  const data = await setup(page);
  const fixture = youtubeReplay(18);
  data.guides.set(18, fixture);
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await frame.evaluate(el => el.dataset['original'] = 'yes');
  const refresh = async (guide: ChannelGuide) => {
    data.guides.set(18, guide);
    const response = page.waitForResponse(guideRequest(18));
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await (await response).finished();
  };
  const updated = structuredClone(fixture);
  updated.serverTime = '2026-12-12T18:05:02Z';
  updated.offsetSeconds = 302;
  updated.replay!.video.title = 'Updated finals';
  await refresh(updated);
  await expect(page.locator('.stream-view')).toContainText('Updated finals');
  await expect(frame).toHaveAttribute('data-original', 'yes');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');

  // The owner has the entire interval, including commentary and breaks.
  const reservation = { startsAt: '2026-12-12T18:05:30Z', endsAt: '2026-12-12T18:06:30Z' };
  const broadcast = { ...live(18).live[0], title: 'Opening commentary', evidence: 'curated', expiresAt: reservation.endsAt };
  const takeover: ChannelGuide = {
    ...updated, ...reservation, kind: 'live', serverTime: reservation.startsAt, replay: null,
    slots: [], reservations: [reservation], liveWindow: liveWindow(reservation),
    offsetSeconds: null, live: [broadcast], nextTransitionAt: broadcast.expiresAt
  };
  await refresh(takeover);
  await expect(page.locator('.stream-identity h2')).toHaveText('Tournament coverage');
  await expect(page.locator('.on-air strong')).toHaveText('Live · Twitch');
  await expect(page.locator('[data-game="18"]')).toContainText('Tournament coverage');
  await expect(page.locator('.lineup')).not.toContainText('Updated finals');
  await expect(frame).toHaveCount(1);
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  await frame.evaluate(el => el.dataset['continuous'] = 'yes');
  await refresh({ ...takeover, serverTime: '2026-12-12T18:06:00Z', live: [{ ...broadcast, title: 'Intermission' }] });
  await expect(page.locator('.stream-identity h2')).toHaveText('Tournament coverage');
  await expect(page.locator('.on-air strong')).toHaveText('Live · Twitch');
  await expect(frame).toHaveAttribute('data-continuous', 'yes');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await expect(frame).not.toHaveAttribute('data-position', /.+/);

  // The visible replay starts at the exclusive end, 390 seconds into the source.
  const clipped = { ...updated.replay!, sourceStartsAt: updated.replay!.startsAt, startsAt: reservation.endsAt };
  await refresh({ ...updated, serverTime: reservation.endsAt, slots: [clipped], replay: clipped,
    liveWindow: null, offsetSeconds: 390 });
  await expect(page.locator('.stream-identity h2')).toHaveText('Updated finals');
  await expect(frame).toHaveCount(1);
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  await expect(frame).toHaveAttribute('data-position', /^39[0-4]$/);
  await expect(frame).not.toHaveAttribute('data-original', 'yes');
  await expect(page.locator('[data-game="18"]')).toHaveAttribute('aria-pressed', 'true');
  // The selected game stays current while all other rows are below the fold.
  await expect(page.locator('[data-game]').first()).not.toBeInViewport();
  expect(data.reads).toEqual([...roster.map(item => item.gameId), 18, 18, 18, 18]);
  await captureViewer(page, 'player');
  expect(data.catalogueReads).toBe(5);
  expect(data.reads.filter(id => id === 18)).toHaveLength(5);
  expect(data.errors).toEqual([]);
});

test('automatically starts the next approved program at the exclusive replay boundary', async ({ page }) => {
  await page.clock.install();
  const data = await setup(page);
  const fixture = replay(18);
  fixture.serverTime = '2026-12-12T18:29:50Z';
  fixture.offsetSeconds = 1790;
  data.guides.set(18, fixture);
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveAttribute('data-media', 'v9000000001');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  const next = youtubeReplay(18);
  next.version++;
  next.reservations = [];
  next.serverTime = next.replay!.startsAt = fixture.replay!.endsAt;
  next.replay!.endsAt = next.endsAt!;
  next.nextTransitionAt = next.endsAt;
  next.offsetSeconds = 0;
  data.guides.set(18, next);
  await page.clock.fastForward(10_000);
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await expect(frame).toHaveAttribute('data-position', /^[0-4](\.\d+)?$/);
  expect(data.errors).toEqual([]);
});

test('honors explicit mute across selections and restores the last playable channel muted on reload', async ({ page }) => {
  const data = await setup(page);
  data.guides.set(49783, live(49783));
  data.guides.set(18, youtubeReplay(18));
  await page.goto('/watch-guide');
  const player = page.locator('app-watch-guide-player');
  const frame = player.locator('iframe');
  const controls = page.locator('.stream-view .now-controls');
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  await controls.getByRole('button', { name: 'Unmute', exact: true }).click();
  await expect(frame).toHaveAttribute('data-muted', 'false');
  await controls.getByRole('button', { name: 'Mute', exact: true }).click();
  await page.locator('[data-game="18"]').click();
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await frame.scrollIntoViewIfNeeded();
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  await controls.getByRole('button', { name: 'Unmute', exact: true }).click();
  await expect(frame).toHaveAttribute('data-muted', 'false');
  const beforeReload = data.reads.length;
  await page.reload();
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  expect(data.reads[beforeReload]).toBe(18);
  data.guides.set(18, empty(18));
  await page.reload();
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await expect(frame).toHaveAttribute('data-attempts', 'muted');
  expect(data.errors).toEqual([]);
});

test('stops an expiring replay and reads the next state even without a version change', async ({ page }) => {
  const data = await setup(page);
  const fixture = replay(18);
  fixture.serverTime = '2026-12-12T18:29:58Z';
  fixture.offsetSeconds = 1798;
  data.guides.set(18, fixture);
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveAttribute('data-time', '0h29m58s');
  data.guides.set(18, { ...empty(18), version: fixture.version, serverTime: fixture.replay!.endsAt });
  await expect(page.locator('.stream-view')).toContainText('BROADCAST STANDBY');
  await expect(frame).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rejoin schedule' })).toHaveCount(0);
  expect(data.reads.filter(id => id === 18)).toHaveLength(2);
  expect(data.errors).toEqual([]);
});

test('standby counts down to the next replay using Junes time without mounting a player', async ({ page }) => {
  await page.clock.install({ time: new Date('2030-01-01T00:00:00Z') });
  const data = await setup(page);
  const future = replay(18);
  data.guides.set(18, { ...future, serverTime: '2026-12-12T17:57:00Z', kind: 'empty',
    nextTransitionAt: future.startsAt, replay: null, offsetSeconds: null });
  await page.goto('/watch-guide');
  await page.locator('[data-game="18"]').click();
  await expect(page.locator('.stream-view')).toContainText('BROADCAST STANDBY');
  const pattern = page.locator('.stream-view app-watch-test-pattern');
  await expect(pattern).toContainText('Invitational finals');
  await expect(pattern.getByRole('timer')).toHaveText(/00:0(3:00|2:59)/);
  await page.clock.fastForward(10_000);
  await expect(pattern.getByRole('timer')).toHaveText(/00:02:(50|49)/);
  await captureViewer(page, 'countdown');
  await page.getByRole('button', { name: 'Schedule', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('article strong')).toHaveText(['Invitational finals', 'Reserved window']);
  await expect(page.locator('app-watch-guide-player')).toHaveCount(0);
  expect(data.errors).toEqual([]);
});

test('recovers an unavailable roster and keeps the 390px player and lineup within the viewport', async ({ page }) => {
  const data = await setup(page);
  data.rosterError = true;
  data.guides.set(18, replay(18));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/watch-guide');
  await expect(page.getByRole('button', { name: 'Retry channels' })).toBeVisible();
  await expect(page.locator('[data-game]')).toHaveCount(0);
  data.rosterError = false;
  await page.getByRole('button', { name: 'Retry channels' }).click();
  await expect(page.getByText('Open on Twitch')).toHaveAttribute('href', 'https://www.twitch.tv/videos/9000000001?t=0h5m0s');
  await expect(page.locator('.stream-view iframe')).toHaveCount(0);
  const scroller = page.locator('.scrollbox');
  const name = page.locator('.channel-name').first();
  const left = (await name.boundingBox())!.x;
  await scroller.evaluate(element => { element.scrollLeft = 500; });
  expect(Math.abs((await name.boundingBox())!.x - left)).toBeLessThan(2);
  expect(await scroller.evaluate(element => element.scrollLeft)).toBeGreaterThan(300);
  await page.getByRole('button', { name: 'Return to now' }).click();
  expect(await scroller.evaluate(element => element.scrollLeft)).toBe(0);
  const schedule = page.getByRole('button', { name: 'Schedule for Ultimate Marvel vs Capcom 3', exact: true });
  await expect(schedule).toContainText(/Schedule/i);
  await schedule.click();
  await expect(page.getByRole('dialog')).toContainText('Invitational finals');
  await page.keyboard.press('Escape');
  await expect(schedule).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.watch-guide').screenshot({ path: 'test-results/watch-guide/connected-mobile.png' });
  const first = page.locator('.lineup .row').first();
  await expect(first.locator('.empty')).toBeVisible();
  // Tap the visible left edge of the empty timeline beside the pinned channel.
  await first.locator('button.tune-track').click({ position: { x: 24, y: 24 } });
  await expect(first.locator('[data-game]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.stream-view')).toContainText('BROADCAST STANDBY');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(data.errors).toEqual([]);
});

for (const [timezoneId, localDay] of [
  ['America/Los_Angeles', 'Sun, Dec 13'], ['Asia/Tokyo', 'Mon, Dec 14'], ['Asia/Seoul', 'Mon, Dec 14']
]) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId, locale: 'en-US' });
    test('keeps Eastern dates and local airtimes on opposite sides of midnight', async ({ page }) => {
      const data = await setup(page);
      const serverTime = '2026-12-14T04:59:45Z';
      for (const guide of data.guides.values()) guide.serverTime = serverTime;
      await page.goto('/watch-guide');
      const days = page.locator('.days button');
      await expect(days.first()).toHaveAccessibleName('Sun, Dec 13');
      await expect(page.locator('.range span')).toContainText(localDay);
      await expect(days.last()).toHaveAccessibleName('Sat, Dec 19');
      for (const guide of data.guides.values()) guide.serverTime = '2026-12-14T05:00:00Z';
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await expect(days.first()).toHaveAccessibleName('Mon, Dec 14');
      await expect(days.last()).toHaveAccessibleName('Sun, Dec 20');
      await expect(page.locator('.range span')).toContainText(localDay);
      expect(data.errors).toEqual([]);
    });
  });
}

test('clicking a future slot tunes the channel to its fresh current replay without opening a dialog', async ({ page }) => {
  const data = await setup(page);
  const gameId = roster[0].gameId;
  const guide = youtubeReplay(gameId);
  const current = guide.replay!;
  const future = {
    startsAt: current.endsAt, endsAt: guide.endsAt!,
    video: { ...current.video, title: 'Later finals', videoId: 'futurevid01' }
  };
  const published = { ...guide, reservations: [], slots: [current, future] };
  data.guides.set(gameId, published);
  data.guides.set(49783, live(49783));
  await page.goto('/watch-guide');
  const player = page.locator('.stream-view iframe');
  await expect(player).toHaveAttribute('data-media', 'fixturechannel');
  const first = page.locator('.lineup .row').first();
  const later = first.locator('.slot').filter({ hasText: future.video.title });
  await expect(later).toBeVisible();
  const reads = () => data.reads.filter(id => id === gameId).length;
  expect(reads()).toBe(1);
  data.guides.set(gameId, { ...published, serverTime: '2026-12-12T18:06:00Z', offsetSeconds: 360 });
  await later.click();
  await expect(first.locator('[data-game]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.stream-identity h2')).toHaveText(current.video.title);
  await expect(player).toHaveAttribute('data-media', current.video.videoId);
  await expect(player).toHaveAttribute('data-playing', 'true');
  await expect(player).toHaveAttribute('data-position', /^36[0-4]$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(reads()).toBe(2);
  expect(data.errors).toEqual([]);
});

test('browses seven dates and five-hour slots on Junes time without changing the broadcast', async ({ page }) => {
  const data = await setup(page);
  const base = Date.parse('2026-12-13T19:00:00Z');
  const stamp = (minutes: number) => new Date(base + minutes * 60000).toISOString();
  const programs = [
    ['Flow State #7', 'Flow State #6'], ['Fatal Fury #27', 'Fatal Fury #26'],
    ['World Tour qualifier', 'Granblue finals'], ['Strive #234', 'Strive #233'],
    ['Tōkon #15', 'Tōkon #12'], ['World Warrior', 'Street Fighter #46'],
    ['Tekken 8 #145', 'Tekken 8 #144'], ['Season 8 Championship', 'Marvel finals']
  ];
  for (const [i, { gameId }] of roster.entries()) {
    const guide = youtubeReplay(gameId);
    const slot = (start: number, end: number, title: string) => ({
      startsAt: stamp(start), endsAt: stamp(end),
      video: { ...guide.replay!.video, title, durationSeconds: (end - start) * 60,
        verifiedAt: stamp(-120), validUntil: stamp(1200) }
    });
    const boundary = [196, 198, 182, 192, 205, 180, 128, 245][i];
    const current = slot(-30, boundary, programs[i][0]);
    const next = slot(boundary, 350, programs[i][1]);
    const slots = [current, next];
    const reservations = [];
    if (gameId === 114292) {
      reservations.push({ startsAt: stamp(350), endsAt: stamp(380) });
      slots.push(slot(650, 710, 'Monday morning pools'));
    }
    if (gameId === 43868) {
      slots.pop();
      reservations.push({ startsAt: stamp(210), endsAt: stamp(290) });
    }
    const onAir = gameId === 49783;
    const liveNow = { ...live(gameId).live[0], verifiedAt: stamp(27), expiresAt: stamp(32), title: 'Break the Lake' };
    data.guides.set(gameId, {
      ...guide, startsAt: stamp(-30), endsAt: stamp(720), serverTime: stamp(30), publishedAt: stamp(-60),
      slots, reservations, kind: onAir ? 'live' : 'replay', replay: onAir ? null : current,
      live: onAir ? [liveNow] : [], nextTransitionAt: onAir ? liveNow.expiresAt : current.endsAt,
      offsetSeconds: onAir ? null : 3600
    });
  }
  await page.clock.setFixedTime(new Date('2030-01-01T00:00:00Z'));
  await page.goto('/watch-guide');
  const grid = page.locator('.lineup');
  const dates = grid.locator('.days button');
  const selected = page.locator('[data-game="49783"]');
  const player = page.locator('.stream-view iframe');
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await expect(player).toHaveAttribute('data-playing', 'true');
  await player.evaluate(frame => frame.setAttribute('data-original', 'yes'));
  // Let the row below the live channel load before measuring schedule navigation.
  await grid.locator('.scrollbox').scrollIntoViewIfNeeded();
  await expect(grid.locator('.row').last()).toContainText('Season 8 Championship');
  const reads = data.reads.length;
  await expect(dates).toHaveCount(7);
  await expect(dates.first()).toContainText('Sun');
  await expect(dates.last()).toContainText('Sat');
  await expect(grid.locator('.hours span')).toHaveCount(6);
  await expect(grid.locator('.marker i')).toHaveCount(1);
  const liveRow = grid.locator('.row').filter({ has: selected });
  await expect(liveRow.locator('.slot.confirmed')).toContainText('Break the Lake');
  await expect(liveRow).not.toContainText('Tekken 8 #145');
  await expect(liveRow.locator('[title*="Tekken 8 #145"], [aria-label*="Tekken 8 #145"]')).toHaveCount(0);
  const first = grid.locator('.row').first();
  const second = first.locator('.slot').nth(1);
  await expect(second).toContainText('Flow State #6');
  const track = (await first.locator('.track').boundingBox())!;
  const box = (await second.boundingBox())!;
  expect((box.x - track.x) / track.width).toBeCloseTo(196 / 300, 2);
  expect(box.width / track.width).toBeCloseTo(104 / 300, 2);
  await grid.screenshot({ path: 'test-results/watch-guide/timeline-desktop.png' });
  const schedule = first.getByRole('button', { name: 'Schedule for ' + roster[0].name, exact: true });
  await expect(schedule).toContainText(/Schedule/i);
  await schedule.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Flow State #6');
  await expect(dialog).toContainText('Monday morning pools');
  await page.keyboard.press('Escape');
  await expect(schedule).toBeFocused();
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await first.locator('.slot').first().press('ArrowRight');
  await expect(second).toBeFocused();
  await second.press('ArrowLeft');
  await expect(first.locator('.slot').first()).toBeFocused();
  await page.getByRole('button', { name: 'Next hour' }).click();
  await expect(grid.locator('.marker')).toHaveCount(0);
  await expect(first.locator('.reserved')).toContainText('Reserved window');
  await dates.nth(1).click();
  await expect(first).toContainText('Monday morning pools');
  await dates.last().click();
  await expect(grid.locator('.empty')).toHaveCount(8);
  await page.getByRole('slider', { name: 'Schedule start time' }).press('End');
  await expect(page.getByRole('button', { name: 'Next hour' })).toBeDisabled();
  await page.getByRole('button', { name: 'Return to now' }).click();
  await expect(dates.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await expect(player).toHaveAttribute('data-original', 'yes');
  await expect(player).toHaveAttribute('data-playing', 'true');
  expect(data.reads).toHaveLength(reads);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(grid.locator('.row')).toHaveCount(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await grid.screenshot({ path: 'test-results/watch-guide/timeline-mobile.png' });
  expect(data.errors).toEqual([]);
});
