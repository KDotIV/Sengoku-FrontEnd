import { expect, Page, test } from '@playwright/test';
import { afterGuide, interceptViewers } from '../watch-guide/synthetic-viewers';
import type { ChannelGuide } from '../../src/app/services/watch-guide.models';
import type {
  OperatorCommand, OperatorGame, OperatorReceipt, OperatorStatus, OperatorWindow, ScheduleChange, ScheduleCommit,
  ScheduleImpact, SchedulePreview, ScheduleProposal
} from '../../src/app/services/tv-operations.models';

const admin = '/admin/tv-fgc';
const base = '/api/admin/junes/operations';
const serverTime = '2026-12-19T22:35:00Z';
const csrf = 'synthetic-tv-csrf';
const reason = 'The preceding bracket is running late.';
const decisionId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function game(gameId: number, title: string, startsAt: string, endsAt: string, current = false): OperatorGame {
  const suffix = String(gameId).padStart(12, '0');
  const slot: OperatorWindow = {
    airingId: '00000001-0000-4000-8000-' + suffix, programId: '00000002-0000-4000-8000-' + suffix,
    startsAt, endsAt, title
  };
  return {
    gameId, state: current ? 'reserved' : 'standby', scheduleRevision: 12, guideVersion: 3,
    canMarkDelayed: current, windows: [slot], current: current ? slot : null, next: current ? null : slot,
    scheduleObservedAt: serverTime, scheduleUpdatedAt: serverTime
  };
}

const strive = game(33945, 'Evening Clash', '2026-12-19T22:00:00.123456Z', '2026-12-19T23:00:00Z', true);
const tekken = game(49783, 'Iron Circuit Finals', '2026-12-20T01:00:00.123456Z', '2026-12-20T02:00:00.123456Z');
const tokon = game(107706, 'Heroes Invitational', '2026-12-20T19:00:00Z', '2026-12-20T20:00:00Z');

function target(game: OperatorGame) {
  const { airingId, programId, startsAt, endsAt } = game.windows[0];
  return { gameId: game.gameId, airingId, programId, expectedScheduleRevision: game.scheduleRevision,
    originalStartsAt: startsAt, originalEndsAt: endsAt };
}

const changes: ScheduleChange[] = [
  { ...target(tekken), startsAt: '2026-12-20T01:05:00.123456Z', endsAt: '2026-12-20T02:05:00.123456Z' },
  { ...target(tokon), startsAt: '2026-12-20T19:05:00Z', endsAt: '2026-12-20T20:05:00Z' }
];

function impacts(change: ScheduleChange, programmingDate: string, title: string, replay: string): ScheduleImpact[] {
  const { gameId, airingId, programId, originalStartsAt, originalEndsAt, startsAt, endsAt } = change;
  const live = { kind: 'plannedLive' as const, title, airingId, programId };
  return [
    { gameId, programmingDate, startsAt: originalStartsAt, endsAt: startsAt, before: live, after: { kind: 'gap' } },
    { gameId, programmingDate, startsAt: originalEndsAt, endsAt, before: { kind: 'replay', title: replay }, after: live }
  ];
}

async function setup(page: Page, role: 'anonymous' | 'member' | 'admin' = 'admin') {
  const status: OperatorStatus = {
    version: 0, halted: false, refreshVersion: 0, completedRefresh: 0, appliedVersion: 0,
    draining: false, serverTime, heartbeatAt: serverTime, apiReady: true, workerFresh: true, synchronized: true,
    games: structuredClone([strive, tekken, tokon])
  };
  const data = {
    status, userId: 1,
    calls: [] as string[], commands: [] as OperatorCommand[], proposals: [] as ScheduleProposal[],
    commits: [] as ScheduleCommit[], loseReply: false, missingReceipt: false, deny: false, conflict: false,
    expiresAt: '2026-12-19T22:37:00Z', unexpected: [] as string[]
  };
  let receipt: OperatorReceipt | undefined;
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (url.origin !== 'http://127.0.0.1:4281') return route.abort();
    if (!/^\/(?:api|junes|internal)(?:\/|$)/.test(path)) return route.continue();
    const method = req.method();
    data.calls.push(method + ' ' + path);
    expect(url.search).toBe('');
    expect(req.headers()['x-junes-admin-key']).toBeUndefined();
    expect(req.headers()['x-junes-operator-id']).toBeUndefined();
    expect(req.headers()['x-csrf-token']).toBe(method === 'POST' ? csrf : undefined);
    if (method === 'GET' && path === '/api/user/Session') return role === 'anonymous'
      ? route.fulfill({ status: 401, json: {} })
      : route.fulfill({ json: { userId: data.userId, playerId: 2, userName: 'Test user', isAdmin: role === 'admin' } });
    if (method === 'GET' && path === '/api/user/Csrf') return route.fulfill({ json: { requestToken: csrf } });
    if (method === 'GET' && path === base + '/status') return route.fulfill({ json: status });
    if (method === 'GET' && receipt && path === base + '/receipts/' + receipt.requestId) {
      if (data.missingReceipt) return route.fulfill({ status: 404, json: {} });
      return route.fulfill({ json: receipt });
    }
    if (method === 'POST' && path === base + '/adjustments/preview') {
      const proposal: ScheduleProposal = req.postDataJSON();
      data.proposals.push(proposal);
      const preview: SchedulePreview = {
        ...proposal, serverTime, expiresAt: data.expiresAt, previewToken: 'syntheticPreview_' + data.proposals.length,
        impacts: proposal.changes.flatMap(item => item.gameId === tekken.gameId
          ? impacts(item, '2026-12-19', tekken.windows[0].title, 'West Coast Top Eight')
          : impacts(item, '2026-12-20', tokon.windows[0].title, 'Sunday Pools'))
      };
      return route.fulfill({ json: preview });
    }
    if (method === 'POST' && (path === base + '/commands' || path === base + '/adjustments/commit')) {
      const body: OperatorCommand | ScheduleCommit = req.postDataJSON();
      if ('action' in body) data.commands.push(body);
      else data.commits.push(body);
      if (data.deny) return route.fulfill({ status: 403, json: { title: 'Admin access is required.' } });
      if (data.conflict) {
        data.conflict = false;
        return route.fulfill({ status: 409, json: { title: 'Review a new preview.' } });
      }
      status.appliedVersion = ++status.version;
      if ('action' in body && body.action === 'markDelayed') {
        status.games[0].canMarkDelayed = false;
        status.games[0].state = 'backup-replay';
      } else {
        for (const change of 'action' in body ? [body] : body.changes) {
          const affected = status.games.find(g => g.gameId === change.gameId)!;
          affected.scheduleRevision++;
          Object.assign(affected.next!, { startsAt: change.startsAt, endsAt: change.endsAt });
        }
      }
      receipt = { requestId: body.requestId, action: 'action' in body ? body.action : 'adjustSchedule',
        version: status.version, halted: false, refreshVersion: 0, serverTime };
      return data.loseReply ? route.abort('failed') : route.fulfill({ json: receipt });
    }
    data.unexpected.push(method + ' ' + path);
    return route.fulfill({ status: 404, json: {} });
  });
  return data;
}

const sessionRead = 'GET /api/user/Session';
const initial = [sessionRead, 'GET ' + base + '/status'];
const csrfRead = 'GET /api/user/Csrf';
const previewPost = 'POST ' + base + '/adjustments/preview';
const commitPost = 'POST ' + base + '/adjustments/commit';
const statusRead = 'GET ' + base + '/status';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function addFiveMinuteMove(page: Page, name: RegExp) {
  await page.getByRole('button', { name }).click();
  await page.getByLabel('Start shift (minutes)', { exact: true }).fill('5');
  await page.getByLabel('End shift (minutes)', { exact: true }).fill('5');
  await button(page, 'Add to plan').click();
}

for (const role of ['anonymous', 'member'] as const) {
  test(role + ' cannot see controls or request TV_FGC status on direct navigation', async ({ page }) => {
    const data = await setup(page, role);
    await page.goto(admin);
    const main = page.locator('main');
    if (role === 'anonymous') {
      await expect(main.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', /returnTo=(%2F|\/)admin(%2F|\/)tv-fgc/i);
    } else {
      await expect(main).toContainText(/administrator access is required/i);
    }
    await expect(page.locator('nav a[href="/admin/tv-fgc"]')).toHaveCount(0);
    await expect(main.getByRole('button', { name: /mark delayed|preview changes|add to plan/i })).toHaveCount(0);
    expect(data.calls).toEqual(['GET /api/user/Session']);
    expect(data.unexpected).toEqual([]);
  });
}

test('changing administrators in another tab discards the private draft before sending', async ({ page }) => {
  const data = await setup(page);
  await page.goto(admin);
  await button(page, 'Mark delayed').click();
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  data.userId = 2;
  await button(page, 'Confirm delay').click();
  await expect(page.locator('app-tv-admin')).toContainText('Sign in with an administrator account');
  await expect(page.getByLabel('Reason', { exact: true })).toHaveCount(0);
  await expect(page.locator('nav a[href="/admin/tv-fgc"]')).toHaveCount(0);
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead]);
  expect(data.commands).toHaveLength(0);
});

test('Mark delayed preserves the exact reservation and recovers a lost response without a second write', async ({ page }) => {
  const data = await setup(page);
  data.loseReply = true;
  await page.goto(admin);
  await expect(page.locator('nav a[href="/admin/tv-fgc"]')).toBeVisible();
  await expect(button(page, 'Mark delayed')).toBeEnabled();
  await page.screenshot({ path: 'test-results/vip/tv-admin-overview.png', fullPage: true });
  await button(page, 'Mark delayed').click();
  await expect(page.getByRole('region', { name: 'Review decision' })).toContainText(strive.windows[0].startsAt);
  const reviewedId = await page.getByRole('region', { name: 'Review decision' }).locator('p code').innerText();
  await expect(button(page, 'Confirm delay')).toBeDisabled();
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  expect(data.calls).toEqual(initial);
  await button(page, 'Confirm delay').click();
  await expect.poll(() => data.calls.length).toBe(7);
  const requestId = data.commands[0].requestId;
  expect(requestId).toBe(reviewedId);
  expect(requestId).toMatch(decisionId);
  expect(data.commands).toEqual([{ ...target(strive), requestId, action: 'markDelayed',
    reason, expectedVersion: 0, confirm: true }]);
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead, 'POST ' + base + '/commands',
    'GET ' + base + '/receipts/' + requestId, statusRead]);
  await expect(page.locator('main')).toContainText(requestId);
  await expect(page.locator('main')).toContainText('Control v1');
  await expect(button(page, 'Confirm delay')).toHaveCount(0);
  await expect(button(page, 'Mark delayed')).toHaveCount(0);
  expect(data.unexpected).toEqual([]);
});

test('revoked TV_FGC access clears the confirmation and reason', async ({ page }) => {
  const data = await setup(page);
  data.deny = true;
  await page.goto(admin);
  await button(page, 'Mark delayed').click();
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  await button(page, 'Confirm delay').click();
  await expect(page.locator('main')).toContainText(/administrator access is required/i);
  await expect(page.getByLabel('Reason', { exact: true })).toHaveCount(0);
  await expect(button(page, 'Mark delayed')).toHaveCount(0);
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead, 'POST ' + base + '/commands']);
  expect(data.unexpected).toEqual([]);
});

test('a missing receipt leaves changes blocked until the same decision is recovered', async ({ page }) => {
  const data = await setup(page);
  data.loseReply = data.missingReceipt = true;
  await page.goto(admin);
  await button(page, 'Mark delayed').click();
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  await button(page, 'Confirm delay').click();
  const lookup = button(page, 'Check receipt');
  await expect(lookup).toBeEnabled();
  await expect(page.getByRole('alert')).toContainText('Outcome unknown');
  await page.getByRole('button', { name: /Tekken 8/i }).click();
  await expect(page.getByLabel('End shift (minutes)')).toBeDisabled();
  data.missingReceipt = false;
  await lookup.click();
  await expect(lookup).toHaveCount(0);
  await expect(page.getByLabel('End shift (minutes)')).toBeEnabled();
  expect(data.commands).toHaveLength(1);
  const receipt = 'GET ' + base + '/receipts/' + data.commands[0].requestId;
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead, 'POST ' + base + '/commands', receipt, statusRead, receipt, statusRead]);
});

test('a single future trim requires confirmation and sends both exact bounds', async ({ page }) => {
  const data = await setup(page);
  await page.goto(admin);
  await page.getByRole('button', { name: /Tekken 8/i }).click();
  await page.getByLabel('End shift (minutes)').fill('-5');
  await button(page, 'Add to plan').click();
  await button(page, 'Review single trim').click();
  await expect(button(page, 'Confirm trim')).toBeDisabled();
  expect(data.calls).toEqual(initial);
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  await button(page, 'Confirm trim').click();
  await expect(page.locator('main')).toContainText('Control v1');
  expect(data.commands).toEqual([{ ...target(tekken), requestId: expect.stringMatching(decisionId),
    action: 'editSlot', expectedVersion: 0, confirm: true, reason,
    startsAt: tekken.windows[0].startsAt, endsAt: '2026-12-20T01:55:00.123456Z' }]);
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead, 'POST ' + base + '/commands', statusRead]);
});

test('expires an idle preview on its server deadline without sending a commit', async ({ page }) => {
  const data = await setup(page);
  data.expiresAt = '2026-12-19T22:35:01Z';
  await page.goto(admin);
  await addFiveMinuteMove(page, /Tekken 8/i);
  await button(page, 'Preview changes').click();
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  await expect(page.getByRole('alert')).toContainText('Preview expired');
  await expect(button(page, 'Confirm schedule')).toBeDisabled();
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead, previewPost]);
});

test('previews two Eastern dates, rejects a stale commit and submits only the newly reviewed plan', async ({ page }) => {
  const data = await setup(page);
  await page.goto(admin);
  for (const name of [/Tekken 8/i, /MARVEL Tōkon/i]) await addFiveMinuteMove(page, name);
  const proposal = { expectedVersion: 0, changes };
  const main = page.locator('main');
  const preview = button(page, 'Preview changes');
  const confirm = button(page, 'Confirm schedule');
  expect(data.calls).toEqual(initial);
  await preview.click();
  await expect(confirm).toBeDisabled();
  const review = page.getByRole('region', { name: 'Review decision' });
  await expect(review.getByRole('article')).toHaveCount(4);
  await expect(review).toContainText('2026-12-19 ET');
  await expect(review).toContainText('2026-12-20 ET');
  await expect(review).toContainText('West Coast Top Eight');
  await expect(review).toContainText('Sunday Pools');
  await expect(review.getByText('After · Gap', { exact: true })).toHaveCount(2);
  expect(data.proposals).toEqual([proposal]);
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead, previewPost]);
  expect(await page.content()).not.toContain('syntheticPreview_');
  expect(await page.content()).not.toContain(csrf);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/vip/tv-admin' + (width === 390 ? '-mobile' : '') + '.png', fullPage: true });
  }

  data.conflict = true;
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  await confirm.click();
  await expect(main).toContainText('The change conflicted with the current schedule or the preview expired.');
  await expect(confirm).toHaveCount(0);
  await expect(preview).toBeEnabled();
  expect(data.commits).toHaveLength(1);
  await preview.click();
  await expect(review).toBeVisible();
  expect(await page.content()).not.toContain('syntheticPreview_');
  await page.getByLabel('Reason', { exact: true }).fill(reason);
  await confirm.click();
  await expect.poll(() => data.calls.length).toBe(13);
  expect(data.proposals).toEqual([proposal, proposal]);
  expect(data.commits).toHaveLength(2);
  const [first, second] = data.commits;
  expect(first.requestId).not.toBe(second.requestId);
  for (const [index, commit] of data.commits.entries()) {
    expect(commit.requestId).toMatch(decisionId);
    expect(commit).toEqual({ ...proposal, requestId: commit.requestId, previewToken: 'syntheticPreview_' + (index + 1),
      confirm: true, reason });
  }
  await expect(main).toContainText(second.requestId);
  await expect(main).toContainText('Control v1');
  await expect(review).toHaveCount(0);
  expect(data.calls).toEqual([...initial, csrfRead, sessionRead, previewPost, sessionRead, commitPost, statusRead, sessionRead, previewPost, sessionRead, commitPost, statusRead]);
  expect(data.unexpected).toEqual([]);
});

// Project only the public schedule from the synthetic operator's committed state.
// A preview, a rejected commit or a private field cannot alter either viewer.
function tekkenGuide(status: OperatorStatus, seconds: number): ChannelGuide {
  const { gameId, next, guideVersion } = status.games.find(game => game.gameId === tekken.gameId)!;
  const { airingId, programId, startsAt, endsAt } = next!;
  const replay = {
    startsAt: '2026-12-19T22:30:00Z', endsAt: '2026-12-19T23:00:00Z', video: {
      gameId, tournamentId: 100, provider: 'youtube' as const, videoId: 'abcdefghijk',
      broadcasterId: 'UCabcdefghijklmnopqrstuv', title: 'Earlier pools', durationSeconds: 1800,
      verifiedAt: '2026-12-19T22:15:00Z', validUntil: '2026-12-20T03:00:00Z', available: true
    }
  };
  return {
    gameId, version: guideVersion, publishedAt: '2026-12-19T22:20:00Z',
    serverTime: new Date(Date.parse(serverTime) + seconds * 1000).toISOString(),
    kind: 'replay', startsAt: replay.startsAt, endsAt: replay.endsAt, reservations: [], live: [],
    slots: [replay], replay, offsetSeconds: 300 + seconds, nextTransitionAt: replay.endsAt,
    liveWindow: { ...next!, kind: 'plannedLive' },
    corrections: status.version ? [{
      gameId, version: status.version, airingId, programId, startsAt, endsAt,
      originalStartsAt: tekken.next!.startsAt, originalEndsAt: tekken.next!.endsAt
    }] : []
  };
}

test.describe('Admin and public viewers', () => {
  test.use({ timezoneId: 'UTC', locale: 'en-US' });

  test('both open players learn the admin move on the first guide poll after confirmation', async ({ page, context }) => {
    await context.clock.install();
    const data = await setup(page);
    const main = await context.newPage(), compact = await context.newPage();
    const { gameId } = tekken;
    let seconds = 0;
    const viewers = await interceptViewers(main, 4281, [{ gameId, name: 'TEKKEN 8' }],
      id => id === gameId ? tekkenGuide(data.status, seconds) : undefined);
    await Promise.all([page.goto(admin), main.goto('/watch-guide'), compact.goto('/watch-guide/popout/' + gameId)]);
    const both = (check: (viewer: Page) => Promise<void>) => Promise.all([main, compact].map(check));
    const frame = (viewer: Page) => viewer.locator('.stream-view iframe');
    const poll = async () => {
      seconds += 30;
      const received = both(viewer => afterGuide(viewer, gameId));
      await context.clock.fastForward(30_000);
      await received;
    };
    const checkSchedules = async (start: string, times: RegExp) => {
      await expect(main.locator('.track .slot.planned')).toHaveAttribute('data-start', String(Date.parse(start)));
      await both(async viewer => {
        const listing = viewer.getByRole('dialog').locator('article.planned');
        await expect(listing).toContainText(tekken.next!.title);
        await expect(listing).toContainText(times);
        await expect(frame(viewer)).toHaveAttribute('data-mounted', 'before-review');
        await expect(frame(viewer)).toHaveAttribute('data-playing', 'true');
        await expect(frame(viewer)).toHaveAttribute('data-attempts', 'muted');
      });
    };

    await both(async viewer => {
      await expect(frame(viewer)).toHaveAttribute('data-playing', 'true');
      await frame(viewer).evaluate(el => el.dataset['mounted'] = 'before-review');
      await viewer.locator('.stream-view').getByRole('button', { name: 'Schedule', exact: true }).click();
    });
    await checkSchedules(tekken.next!.startsAt, /1:00.*2:00/);
    await addFiveMinuteMove(page, /Tekken 8/i);
    await button(page, 'Preview changes').click();
    await expect(page.getByRole('region', { name: 'Review decision' }).getByRole('article')).toHaveCount(2);
    await poll();
    expect(data.commits).toHaveLength(0);
    await checkSchedules(tekken.next!.startsAt, /1:00.*2:00/);

    await page.getByLabel('Reason', { exact: true }).fill(reason);
    await button(page, 'Confirm schedule').click();
    await expect(page.locator('main')).toContainText('Control v1');
    expect(data.commits).toHaveLength(1);
    expect(data.commits[0].changes).toEqual([changes[0]]);
    await checkSchedules(tekken.next!.startsAt, /1:00.*2:00/);
    await poll();
    await checkSchedules(changes[0].startsAt, /1:05.*2:05/);
    expect(viewers.reads).toEqual([gameId, gameId, gameId]);
    expect(viewers.popupReads).toEqual(viewers.reads);
    expect(viewers.errors).toEqual([]);
    expect(data.unexpected).toEqual([]);
  });
});
