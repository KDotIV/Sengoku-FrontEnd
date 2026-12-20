import { expect, type BrowserContext, type Page } from '@playwright/test';
import { get } from 'node:https';
import { checkServerIdentity, connect } from 'node:tls';
import { test as base } from './test-support';
import type { OperatorStatus, OperatorWindow } from '../../src/app/services/tv-operations.models';
import type { ChannelGuide, GuideCorrection } from '../../src/app/services/watch-guide.models';
import { elapsedMs, readChannelGuide } from '../../src/app/services/watch-guide-contract';
import { readChannelWeek } from '../../src/app/services/watch-week-contract';

const game = 49783;
const channels = '/api/tv/channels';
const guide = '/guide?missedStart=1&corrections=2';
const frontend = 'https://localhost:4200';

// The Junes operator fixture creates an ephemeral TLS certificate. Obtain only its
// public certificate in a TLS handshake, before sending any HTTP requests. Trust it
// for this adapter alone after comparing with the independently supplied pin.
async function fixtureReader(status: OperatorStatus) {
  const origin = process.env['SENGOKU_LOCAL_TV_ORIGIN'] ?? '';
  const pin = (process.env['SENGOKU_LOCAL_TV_PIN'] ?? '').replaceAll(':', '').toUpperCase();
  if (!/^https:\/\/127\.0\.0\.1:\d{4,5}$/.test(origin) || !/^[0-9A-F]{64}$/.test(pin)) {
    throw new Error('Supply the disposable Junes HTTPS loopback origin and public certificate SHA-256.');
  }
  const { hostname, port } = new URL(origin);
  const ca = await new Promise<string>((resolve, reject) => {
    const socket = connect({ host: hostname, port: Number(port), rejectUnauthorized: false }, () => {
      const cert = socket.getPeerX509Certificate();
      socket.destroy();
      if (cert?.fingerprint256.replaceAll(':', '') !== pin) reject(new Error('Unexpected Junes fixture certificate.'));
      else resolve(cert.toString());
    });
    socket.on('error', reject);
    socket.setTimeout(5000, () => socket.destroy(new Error('Local Junes TLS timeout.')));
  });

  // No redirects, cookies, request forwarding or fallback to the development QA proxy.
  const allowed = new Set([channels, ...status.games.map(g => channels + '/' + g.gameId + guide),
    ...[game, 107706].map(id => channels + '/' + id + '/schedule')]);
  let requests = 0;
  return (path: string) => new Promise<unknown>((resolve, reject) => {
    if (!allowed.has(path) || ++requests > 40) throw new Error('Unexpected local Junes request or count.');
    get(origin + path, {
      agent: false, ca, rejectUnauthorized: true, signal: AbortSignal.timeout(5000),
      checkServerIdentity(host, cert) {
        return cert.fingerprint256.replaceAll(':', '') === pin
          ? checkServerIdentity(host, cert) : new Error('Junes fixture certificate changed.');
      }
    }, response => {
      response.setEncoding('utf8');
      let body = '';
      response.on('error', reject);
      response.on('data', chunk => body += chunk);
      response.on('end', () => {
        if (response.statusCode !== 200) return reject(new Error('Local Junes HTTP ' + response.statusCode));
        try { resolve(JSON.parse(body)); } catch { reject(new Error('Invalid local Junes response.')); }
      });
    }).on('error', reject);
  });
}

// Fixture videos are placeholders. Implement only the Twitch replay controls so a
// real provider is never contacted and an unintended reload or seek is observable.
function installReplay() {
  localStorage.setItem('battleledger.watch-guide.last-game', '49783');
  class Player {
    static READY = 'ready';
    static PLAYING = 'playing';
    private readonly frame = document.createElement('iframe');
    private readonly events = new Map<string, () => void>();
    private epoch = 0;
    constructor(id: string, options: { video: string }) {
      this.frame.dataset['video'] = options.video;
      document.getElementById(id)!.appendChild(this.frame);
      queueMicrotask(() => this.events.get('ready')?.());
    }
    addEventListener(event: string, callback: () => void) { this.events.set(event, callback); }
    setMuted(value: boolean) { this.frame.dataset['muted'] = String(value); }
    getMuted() { return this.frame.dataset['muted'] === 'true'; }
    seek(seconds: number) {
      this.epoch = performance.now() - seconds * 1000;
      this.frame.dataset['seek'] = String(this.epoch);
    }
    getCurrentTime() { return (performance.now() - this.epoch) / 1000; }
    play() {
      this.frame.dataset['playing'] = 'true';
      this.events.get('playing')?.();
    }
    destroy() { this.frame.remove(); }
  }
  Object.assign(window, { Twitch: { Player } });
}

type Reader = Awaited<ReturnType<typeof fixtureReader>>;
function next(status: OperatorStatus, id: number) {
  const slot = status.games.find(g => g.gameId === id)?.next;
  if (!slot) throw new Error('Missing future fixture slot.');
  return slot;
}

function sameSlot(actual: OperatorWindow, expected: OperatorWindow) {
  expect(actual.airingId).toBe(expected.airingId);
  expect(actual.programId).toBe(expected.programId);
  expect(actual.title).toBe(expected.title);
  expect(elapsedMs(actual.startsAt, expected.startsAt)).toBe(0);
  expect(elapsedMs(actual.endsAt, expected.endsAt)).toBe(0);
}

async function checkWeeks(read: Reader, status: OperatorStatus) {
  // The development UI has weekly reads off. Check both public projections independently.
  for (const id of [game, 107706]) {
    const week = readChannelWeek(await read(channels + '/' + id + '/schedule'), id);
    expect(week.scheduleRevision).toBe(status.games.find(g => g.gameId === id)!.scheduleRevision);
    const slots = week.days.flatMap(day => day.programs.filter(p => p.kind === 'plannedLive'));
    expect(slots.length).toBeGreaterThan(0);
    for (const slot of slots) sameSlot(slot, next(status, id));
  }
}

async function checkDisplay(page: Page, sample: ChannelGuide, expected: OperatorWindow) {
  expect(sample.kind).toBe('replay');
  sameSlot(sample.liveWindow!, expected);
  expect(elapsedMs(sample.nextTransitionAt!, expected.startsAt)).toBe(0);
  expect(elapsedMs(sample.replay!.endsAt, expected.startsAt)).toBe(0);
  const frame = page.locator('app-watch-guide-player iframe');
  await expect(frame).toHaveAttribute('data-video', 'v' + sample.replay!.video.videoId);
  await expect(frame).toHaveAttribute('data-muted', 'true');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  expect(await page.evaluate(() => document.visibilityState)).toBe('visible');

  const times = await page.evaluate(({ start, end, until }) => {
    const f = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    return { replay: f.formatRange(start, end), from: f.format(end), to: f.format(until) };
  }, { start: Date.parse(sample.replay!.startsAt), end: Date.parse(expected.startsAt), until: Date.parse(expected.endsAt) });
  await expect(page.locator('.on-air .time')).toHaveText(times.replay);
  await page.locator('.stream-view button[aria-haspopup="dialog"]').click();
  const event = page.getByRole('dialog').locator('article.planned');
  await expect(event).toHaveCount(1);
  await expect(event.locator('strong')).toHaveText(expected.title);
  await expect(event).toContainText(times.from);
  await expect(event).toContainText(times.to);
  await page.getByRole('button', { name: 'Close schedule' }).click();
}

async function openViewer(context: BrowserContext, popup: boolean, read: Reader, before: OperatorWindow) {
  let latest: ChannelGuide | undefined;
  let requests = 0;
  await context.addInitScript(installReplay);
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== frontend || request.method() !== 'GET') throw new Error('Unexpected viewer traffic.');
    if (!url.pathname.startsWith('/junes/')) {
      if (url.pathname.startsWith('/internal/') || url.pathname.startsWith('/api/admin/')) {
        throw new Error('Unexpected privileged viewer request.');
      }
      return route.continue();
    }
    const path = url.pathname.slice('/junes'.length) + url.search;
    if (popup && path !== channels && path !== channels + '/' + game + guide) throw new Error('Unexpected pop-out read.');
    const json = await read(path);
    if (path === channels + '/' + game + guide) {
      latest = readChannelGuide(json, game);
      requests++;
    }
    return route.fulfill({ json, headers: { 'cache-control': 'no-store' } });
  });

  const page = await context.newPage();
  await page.goto(frontend + (popup ? '/watch-guide/popout/' + game : '/watch-guide'));
  const frame = page.locator('app-watch-guide-player iframe');
  await expect(frame).toHaveAttribute('data-playing', 'true');
  const original = latest!;
  expect(original.corrections).toEqual([]);
  await checkDisplay(page, original, before);
  const seek = await frame.getAttribute('data-seek');
  expect(seek).toBeTruthy();
  await frame.evaluate(node => node.setAttribute('data-original', 'yes'));

  return async (status: OperatorStatus) => {
    const after = next(status, game);
    // Let each open player discover the edit on its normal 30 second guide poll.
    await expect.poll(() => latest?.corrections?.[0]?.version, { timeout: 43_000, intervals: [500] }).toBe(status.version);
    const updated = latest!;
    expect(requests).toBeGreaterThan(1);
    expect(updated.version).toBe(original.version);
    expect(updated.offsetSeconds!).toBeGreaterThan(original.offsetSeconds!);
    expect(updated.replay!.video.videoId).toBe(original.replay!.video.videoId);
    const changes = updated.corrections!;
    expect(changes).toHaveLength(1);
    const [change] = changes;
    expect(change.gameId).toBe(game);
    expect(elapsedMs(change.originalStartsAt, before.startsAt)).toBe(0);
    expect(elapsedMs(change.originalEndsAt, before.endsAt)).toBe(0);
    sameSlot({ ...change, title: before.title }, after);
    await checkDisplay(page, updated, after);
    await expect(frame).toHaveAttribute('data-original', 'yes');
    await expect(frame).toHaveAttribute('data-seek', seek!);
    const saved: GuideCorrection[] = await page.evaluate(id =>
      JSON.parse(sessionStorage.getItem('battleledger.watch-guide.corrections.' + id) ?? '{}').corrections, game);
    expect(saved).toEqual(changes);
    console.log('%s guide v%d, correction v%d, %s to %s, offset +%ds to +%ds, %d guide reads.',
      popup ? 'Pop-out' : 'Main', updated.version, change.version, before.startsAt, after.startsAt,
      original.offsetSeconds, updated.offsetSeconds, requests);
  };
}

interface Viewers {
  open(before: OperatorStatus): Promise<void>;
  verify(after: OperatorStatus): Promise<void>;
}

export const test = base.extend<{ viewers?: Viewers }>({
  viewers: async ({ browser }, use) => {
    if (process.env['SENGOKU_LOCAL_TV_VIEWERS'] !== '1') return use(undefined);
    const contexts: BrowserContext[] = [];
    let read: Reader;
    let checks: Awaited<ReturnType<typeof openViewer>>[];
    try {
      await use({
        async open(before) {
          read = await fixtureReader(before);
          await checkWeeks(read, before);
          // These independent anonymous pages keep both players attached. A linked pop-out detaches main.
          checks = await Promise.all([false, true].map(async popup => {
            const context = await browser.newContext({
              ignoreHTTPSErrors: true, serviceWorkers: 'block', viewport: { width: 1440, height: 1000 }
            });
            contexts.push(context);
            return openViewer(context, popup, read, next(before, game));
          }));
          console.log('Both anonymous viewers active before preview, local guide and weekly bounds matched.');
        },
        async verify(after) {
          await Promise.all(checks.map(check => check(after)));
          await checkWeeks(read, after);
          console.log('Both open viewers applied the correction on regular polls without replacing or seeking the simulated replay. Both weekly moves matched.');
        }
      });
    } finally {
      await Promise.all(contexts.map(context => context.close()));
    }
  }
});
