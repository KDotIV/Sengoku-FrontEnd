import { expect, Page, test } from '@playwright/test';
import type { ChannelGuide } from '../../src/app/services/watch-guide.models';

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

// Synthetic provider controls exercise the browser lifecycle without loading third-party media.
function installPlayers() {
  class Twitch {
    static READY = 'ready';
    static PLAYING = 'playing';
    static PAUSE = 'pause';
    static ENDED = 'ended';
    static PLAYBACK_BLOCKED = 'blocked';
    static OFFLINE = 'offline';
    listeners = new Map<string, () => void>();
    constructor(id: string, options: { channel?: string; video?: string; time?: string }) {
      const frame = document.createElement('iframe');
      frame.dataset['media'] = options.channel ?? options.video;
      frame.dataset['time'] = options.time ?? '';
      document.getElementById(id)!.appendChild(frame);
      queueMicrotask(() => this.listeners.get('ready')?.());
    }
    addEventListener(key: string, fn: () => void) { this.listeners.set(key, fn); }
    destroy() {}
    play() { this.listeners.get('playing')?.(); }
    pause() { this.listeners.get('pause')?.(); }
    seek() {}
  }
  class YouTube {
    constructor(element: HTMLElement, options: { videoId: string; events: {
      onReady(event: {target: YouTube}): void; onError(event: {data: number}): void;
    } }) {
      const frame = document.createElement('iframe');
      frame.dataset['media'] = options.videoId;
      element.replaceWith(frame);
      frame.addEventListener('synthetic-denial', () => options.events.onError({ data: 150 }));
      queueMicrotask(() => options.events.onReady({ target: this }));
    }
    destroy() {}
    cueVideoById() {}
    playVideo() {}
    pauseVideo() {}
  }
  Object.assign(window, { Twitch: { Player: Twitch }, YT: { Player: YouTube } });
}

async function setup(page: Page) {
  const data = {
    channels: roster, rosterError: false, guides: new Map(roster.map(({gameId}) => [gameId, empty(gameId)])),
    reads: [] as number[], errors: [] as string[]
  };
  page.on('pageerror', error => data.errors.push(error.message));
  await page.addInitScript(installPlayers);
  await page.route('**/*', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.origin !== 'http://127.0.0.1:4282') return route.abort();
    if (path === '/api/user/Session') return route.fulfill({ status: 401, json: {} });
    if (path === '/api/leagues/GetAvailableLeagues') return route.fulfill({ json: [] });
    if (!path.startsWith('/api/') && !path.startsWith('/junes/')) return route.continue();
    expect(request.method()).toBe('GET');
    for (const key of ['authorization', 'x-csrf-token', 'x-junes-admin-key']) expect(request.headers()[key]).toBeUndefined();
    if (path === '/junes/api/tv/channels') {
      return route.fulfill({ status: data.rosterError ? 503 : 200, json: data.channels });
    }
    const match = path.match(/^\/junes\/api\/tv\/channels\/(\d+)\/guide$/);
    if (!match) { data.errors.push(path); return route.abort(); }
    const gameId = Number(match[1]);
    data.reads.push(gameId);
    const guide = data.guides.get(gameId);
    return guide ? route.fulfill({ json: guide }) : route.fulfill({ status: 503, json: {} });
  });
  return data;
}

test('opens from Home and keeps the real channel roster visible on standby', async ({ page }) => {
  const data = await setup(page);
  await page.goto('/');
  await expect(page.getByRole('navigation').getByText('Watch Guide')).toHaveAttribute('href', '/watch-guide');
  await page.getByRole('link', { name: 'Explore Watch Guide' }).click();
  await expect(page).toHaveURL(/\/watch-guide$/);
  await expect(page.locator('[data-game]')).toHaveCount(8);
  await expect(page.locator('.stream-view')).toContainText('BROADCAST STANDBY');
  await expect(page.locator('.watch-guide')).not.toContainText(/Fictional|Smash Ultimate|SYNTHETIC/i);
  expect(data.reads.sort()).toEqual(roster.map(item => item.gameId).sort());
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

test('tunes a replay at the returned offset, rejoins and stops for a reservation', async ({ page }) => {
  const data = await setup(page);
  const fixture = replay(18);
  data.guides.set(18, fixture);
  await page.goto('/watch-guide');
  const frame = page.locator('.stream-view iframe');
  await expect(frame).toHaveAttribute('data-media', 'v9000000001');
  await expect(frame).toHaveAttribute('data-time', '0h5m0s');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Reserved window');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  fixture.serverTime = '2026-12-12T18:12:00Z';
  fixture.offsetSeconds = 720;
  await page.getByRole('button', { name: 'Rejoin schedule' }).click();
  await expect(frame).toHaveAttribute('data-time', '0h12m0s');
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole('button', { name: 'Exit fullscreen' }).click();
  await page.getByRole('separator', { name: 'Resize stream and guide' }).press('Home');
  await expect(frame).toHaveCount(0);
  await expect(page.getByText('Open on Twitch')).toBeVisible();
  await page.getByRole('button', { name: 'Reset viewing layout' }).click();
  await expect(frame).toHaveCount(1);
  data.guides.set(18, { ...fixture, serverTime: fixture.reservations[0].startsAt,
    kind: 'reserved', replay: null, offsetSeconds: null, nextTransitionAt: fixture.endsAt });
  await page.getByRole('button', { name: 'Rejoin schedule' }).click();
  await expect(page.locator('.stream-view')).toContainText('RESERVED WINDOW');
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
  const choose = page.getByRole('combobox', { name: 'Choose live broadcast' });
  await choose.selectOption('1');
  await expect(frame).toHaveAttribute('data-media', 'abcdefghijk');
  await frame.dispatchEvent('synthetic-denial');
  await expect(page.getByRole('button', { name: 'Retry player' })).toBeVisible();
  await expect(page.getByText('Open on YouTube')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abcdefghijk');
  await choose.selectOption('0');
  await expect(frame).toHaveAttribute('data-media', 'fixturechannel');
  await page.locator('[data-game="33945"]').click();
  await expect(frame).toHaveCount(0);
  data.guides.set(33945, replay(33945));
  await page.getByRole('button', { name: 'Retry guide' }).click();
  await expect(frame).toHaveAttribute('data-time', '0h5m0s');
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

test('a future recording appears in the schedule without mounting a player', async ({ page }) => {
  const data = await setup(page);
  const future = replay(18);
  data.guides.set(18, { ...future, serverTime: '2026-12-12T17:57:00Z', kind: 'empty',
    nextTransitionAt: future.startsAt, replay: null, offsetSeconds: null });
  await page.goto('/watch-guide');
  await page.locator('[data-game="18"]').click();
  await expect(page.locator('.stream-view')).toContainText('BROADCAST STANDBY');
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
  const next = page.locator('.next').first();
  await expect.poll(async () => Math.abs((await next.boundingBox())!.x - left - (await name.boundingBox())!.width)).toBeLessThan(2);
  await page.getByRole('button', { name: 'Schedule for Ultimate Marvel vs Capcom 3' }).click();
  await expect(page.getByRole('dialog')).toContainText('Invitational finals');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.watch-guide').screenshot({ path: 'test-results/watch-guide/connected-mobile.png' });
  expect(data.errors).toEqual([]);
});
