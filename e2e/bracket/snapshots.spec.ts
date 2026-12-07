import { expect, Page, Route, test } from '@playwright/test';
import { testCarouselSnapshot, testCompletedSnapshot, testEventSlug, testPlayer, testSnapshot, testWatch, testWatchId } from '../../src/app/services/bracket-snapshot.test-data';
import { BracketWatchResult } from '../../src/app/services/bracket-snapshot.models';

const watchUrl = `/bracket-runner/${testWatchId}`;
const api = '/api/players/BracketRunner';
type Handler = (route: Route) => Promise<void>;

async function setup(page: Page, authenticated = true) {
  const data = {
    authenticated, watch: testWatch(), posts: [] as Record<string, unknown>[], reads: 0, csrf: 0,
    postHandler: null as Handler | null, readHandler: null as Handler | null
  };
  await page.route('**/api/**', async route => {
    const request = route.request(); const path = new URL(request.url()).pathname;
    if (path === '/api/user/Session') return route.fulfill({ status: data.authenticated ? 200 : 401,
      json: data.authenticated ? { userId: 1, playerId: 999, userName: 'Analyst', isAdmin: false } : {} });
    if (path === '/api/user/Csrf') { data.csrf++; return route.fulfill({ json: { requestToken: 'test-csrf' } }); }
    if (path === '/api/user/Login') { data.authenticated = true; return route.fulfill({ json: {} }); }
    if (path === '/api/user/Logout') { data.authenticated = false; return route.fulfill({ status: 204 }); }
    if (path === api + '/Lookup') {
      expect(request.headers()['x-csrf-token']).toBe('test-csrf');
      const body = request.postDataJSON();
      if (body.playerName || body.startggPlayerId) return route.fulfill({ json: { events: [], players: [
        { startggPlayerId: 100, entrantId: 20, gamerTag: 'Mirror' }, { startggPlayerId: 101, entrantId: 21, gamerTag: 'Mirror' }
      ] } });
      expect(body.tournamentSlug).toBe('tournament/autumn-clash');
      return route.fulfill({ json: { events: [
        { eventId: 10, eventSlug: testEventSlug, name: 'Singles', game: 'Street Fighter 6' },
        { eventId: 11, eventSlug: 'tournament/autumn-clash/event/tekken', name: 'Singles', game: 'Tekken 8' }
      ], players: [] } });
    }
    if (path === api + '/Snapshots') {
      expect(request.headers()['x-csrf-token']).toBe('test-csrf');
      data.posts.push(request.postDataJSON());
      if (data.postHandler) return data.postHandler(route);
      return route.fulfill({ json: data.watch });
    }
    if (path === `${api}/Snapshots/${testWatchId}`) {
      data.reads++; expect(request.method()).toBe('GET');
      expect(request.headers()['x-csrf-token']).toBeUndefined();
      if (data.readHandler) return data.readHandler(route);
      return route.fulfill({ json: data.watch });
    }
    // No external/live API fallthrough, including optional app shell reads.
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route('https://example.test/**', route => route.abort());
  return data;
}

async function choosePlayer(page: Page) {
  await expect(page.getByLabel('Player name (exact gamerTag)', { exact: true })).toBeVisible();
  await page.getByLabel('Start.gg tournament or event URL').fill('https://start.gg/tournament/autumn-clash');
  await page.getByLabel('Player name (exact gamerTag)', { exact: true }).fill('Mirror');
  await page.getByRole('button', { name: 'Find player', exact: true }).click();
  await expect(page.getByLabel('Game event', { exact: true })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Find player', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Player name (exact gamerTag)', { exact: true })).toHaveValue('Mirror');
  await page.getByLabel('Game event', { exact: true }).selectOption(testEventSlug);
  await page.getByRole('button', { name: 'Find player', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Generate snapshot', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Player in this event').locator('option')).toHaveCount(3);
  await page.getByLabel('Player in this event').selectOption({ label: 'Mirror · Start.gg #100 · Entrant #20' });
}

test('account login, event/player disambiguation, portrait cards, mobile layout and anonymous sharing', async ({ page, context }) => {
  const data = await setup(page, false);
  data.watch.snapshot!.players[0].profileImageUrl = 'https://example.test/broken-avatar.png';
  await page.goto('/bracket-runner');
  await expect(page.getByLabel('Player name (exact gamerTag)', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find player', exact: true })).toBeDisabled();
  await page.locator('app-bracket-runner').getByRole('link', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('analyst@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/bracket-runner$/);
  await choosePlayer(page);
  await page.getByRole('button', { name: 'Generate snapshot', exact: true }).click();
  await expect(page).toHaveURL(watchUrl);
  expect(data.posts).toEqual([{ eventSlug: testEventSlug, startggPlayerId: 100, forceRefresh: false }]);
  const focal = page.getByRole('article', { name: 'Oni_Shogi player card' });
  await expect(focal.getByRole('img', { name: 'Profile image unavailable' })).toBeVisible();
  await expect(focal.locator('ol li')).toHaveCount(1);
  await expect(page.getByRole('article', { name: 'Rival player card' }).getByText('Next opponent', { exact: true })).toBeVisible();
  await expect(page.getByText('SELECTED PLAYER', { exact: true })).toHaveCount(0);
  await expect(focal.getByRole('link')).toHaveAttribute('href', /start.gg\/tournament\/autumn-clash\/event/);
  await page.screenshot({ path: 'test-results/bracket-desktop.png', fullPage: true });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.screenshot({ path: 'test-results/bracket-mobile.png', fullPage: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy share link' }).click();
  await expect(page.getByText('Snapshot link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(watchUrl);
  data.authenticated = false; await page.reload();
  await expect(focal).toBeVisible(); await expect(page.getByRole('button', { name: 'Refresh snapshot', exact: true })).toBeDisabled();
  expect(data.posts.length).toBe(1);
});

test('alternative next opponents, private and empty histories, and delayed next pool assignment', async ({ page }) => {
  const data = await setup(page); const snapshot = data.watch.snapshot!;
  snapshot.path.push({ ...snapshot.path[0], playerLink: 102, entrantId: 22, gamerTag: 'Private Rival' });
  snapshot.players.push({ ...testPlayer(102, 'Private Rival'), historyStatus: 'Unavailable', bestPlacements: [], topGames: [] });
  snapshot.players[1] = { ...testPlayer(101, 'Rival'), bestPlacements: [], topGames: [] };
  await page.goto(watchUrl);
  await expect(page.getByText('Possible next opponent', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Public game history unavailable.', { exact: true })).toBeVisible();
  await page.getByRole('article', { name: 'Private Rival player card', exact: true }).getByText('Player history', { exact: true }).click();
  await expect(page.getByText('History unavailable', { exact: true })).toBeVisible();
  await page.getByRole('article', { name: 'Rival player card', exact: true }).getByText('Player history', { exact: true }).click();
  await expect(page.getByText('No qualifying final placements in this period.')).toBeVisible();
  const waiting = testSnapshot({ state: 'AwaitingNextRound', path: [], players: [testPlayer()] });
  data.watch = testWatch({ snapshot: waiting, rounds: [waiting] });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.getByText('Awaiting next pool', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Visited pools')).toHaveCount(0);
  const next = testSnapshot({ phaseGroupId: 41, phaseName: 'Top 32', poolName: 'B1', snapshotId: 'new' });
  data.watch = testWatch({ snapshot: next, rounds: [waiting, next] });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.locator('.focal-player .event')).toContainText('Top 32 · Pool B1');
  await page.getByLabel('Visited pools').selectOption('40');
  await expect(page.locator('.focal-player .event')).toContainText('Pools · Pool A1');
  await expect(page.getByText('Viewing a previously visited pool.', { exact: false })).toBeVisible();
});

test('202 polling and failed refresh preserve the last capture and stop in terminal states', async ({ page }) => {
  await page.clock.install();
  const data = await setup(page); await page.goto(watchUrl);
  data.postHandler = route => route.fulfill({ status: 202, json: testWatch({ outcome: 'Refreshing' }) });
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect(page.getByText('A refresh is in progress.', { exact: false })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Rival player card' })).toBeVisible();
  data.watch = testWatch({ lastError: 'Start.gg is temporarily unavailable.' });
  await page.clock.fastForward(5000);
  await expect(page.getByText('Showing the last successful snapshot.', { exact: false })).toBeVisible();
  expect(data.posts.length).toBe(1);
  data.watch = testWatch({ snapshot: testSnapshot({ state: 'Completed', path: [] }) });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.getByText('Completed', { exact: true })).toBeVisible();
  const reads = data.reads; await page.clock.fastForward(120_000); expect(data.reads).toBe(reads);
});

test('shared cooldown and general 429 disable force refresh until Retry-After expires', async ({ page }) => {
  await page.clock.install(); const data = await setup(page); await page.goto(watchUrl);
  data.postHandler = route => route.fulfill({ status: 429, headers: { 'Retry-After': '60' }, json: testWatch({ outcome: 'Cooldown' }) });
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect(page.getByRole('button', { name: /Refresh available in/ })).toBeDisabled();
  await page.clock.fastForward(61_000);
  await expect(page.getByRole('button', { name: 'Refresh snapshot', exact: true })).toBeEnabled();
  data.postHandler = route => route.fulfill({ status: 429, headers: { 'Retry-After': '30' }, body: '' });
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect(page.getByRole('button', { name: /Refresh available in/ })).toBeDisabled();
  await expect(page.getByRole('article', { name: 'Rival player card' })).toBeVisible();
  expect(data.posts.length).toBe(2);
});

test('CSRF rejection fetches a new token on explicit retry and session expiry keeps the public snapshot', async ({ page }) => {
  const data = await setup(page); await page.goto(watchUrl);
  data.postHandler = route => route.fulfill({ status: 400, body: '' });
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('refresh your session');
  const tokens = data.csrf;
  data.postHandler = route => { data.authenticated = false; return route.fulfill({ status: 401, body: '' }); };
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Refresh snapshot', exact: true })).toBeDisabled();
  expect(data.csrf).toBe(tokens + 1);
  await expect(page.getByRole('article', { name: 'Oni_Shogi player card' })).toBeVisible();
  await expect(page.locator('app-bracket-runner').getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', new RegExp(testWatchId));
  expect(data.posts.length).toBe(2);
});

test('ambiguous refresh reads before retry and navigation returns through GET without replay', async ({ page }) => {
  const data = await setup(page); await page.goto(watchUrl);
  data.postHandler = route => route.abort('failed');
  const reads = data.reads;
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Refresh could not be confirmed');
  await expect.poll(() => data.reads).toBeGreaterThan(reads);
  expect(data.posts.length).toBe(1);
  let release!: () => void; const gate = new Promise<void>(resolve => release = resolve);
  data.postHandler = async route => { await gate; await route.fulfill({ status: 202, json: testWatch({ outcome: 'Refreshing' }) }).catch(() => {}); };
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect.poll(() => data.posts.length).toBe(2);
  await page.getByRole('link', { name: 'Find another player' }).click();
  data.watch = testWatch({ snapshot: testSnapshot({ snapshotId: 'recovered-navigation', capturedAt: '2026-12-05T20:00:00Z' }) });
  release(); await page.goto(watchUrl);
  await expect(page.getByRole('region', { name: 'Pool snapshot', exact: true })).toHaveAttribute('data-snapshot-id', 'recovered-navigation');
  expect(data.posts.length).toBe(2);
});

test('initial capture failure retains a share URL and retry context across reload, then handles unavailable reads', async ({ page }) => {
  const data = await setup(page); await page.goto('/bracket-runner'); await choosePlayer(page);
  data.watch = testWatch({ snapshot: null, rounds: [], lastError: 'Initial capture failed.' });
  data.postHandler = route => route.fulfill({ status: 503, json: data.watch });
  await page.getByRole('button', { name: 'Generate snapshot' }).click();
  await expect(page).toHaveURL(watchUrl); await expect(page.getByText('The first capture did not complete.', { exact: false })).toBeVisible();
  await page.reload(); await expect(page.getByRole('button', { name: 'Refresh snapshot', exact: true })).toBeEnabled();
  data.postHandler = null; data.watch = testWatch();
  await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Oni_Shogi player card' })).toBeVisible();
  expect(data.posts[1]).toEqual({ eventSlug: testEventSlug, startggPlayerId: 100, forceRefresh: true });
  data.readHandler = route => route.fulfill({ status: 404, body: '' });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.getByRole('alert')).toContainText('shared snapshot is unavailable');
});

test('both search fields are visible initially; one submission handles a single event and explicit ID searches', async ({ page }) => {
  await setup(page);
  const lookups: Record<string, unknown>[] = [];
  await page.route('**/api/players/BracketRunner/Lookup', async route => {
    const body = route.request().postDataJSON(); lookups.push(body);
    await route.fulfill({ json: { events: [{ eventId: 10, eventSlug: testEventSlug, name: 'Singles', game: 'Street Fighter 6' }],
      players: body.playerName ? [{ startggPlayerId: 100, entrantId: 20, gamerTag: 'Mirror' }] : [] } });
  });
  await page.goto('/bracket-runner');
  const name = page.getByLabel('Player name (exact gamerTag)', { exact: true });
  await expect(name).toBeVisible();
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(name).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.screenshot({ path: 'test-results/bracket-search-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel('Start.gg tournament or event URL').fill('https://start.gg/' + testEventSlug);
  await name.fill('  Mirror  ');
  await name.press('Enter');
  await expect(page.getByRole('button', { name: 'Generate snapshot', exact: true })).toBeEnabled();
  expect(lookups).toEqual([{ tournamentSlug: testEventSlug }, { tournamentSlug: testEventSlug, playerName: 'Mirror' }]);
  await page.screenshot({ path: 'test-results/bracket-search-desktop.png', fullPage: true });
  await page.getByLabel('Find player by').selectOption('id');
  const id = page.getByLabel('Start.gg player ID', { exact: true });
  await expect(id).toHaveValue('');
  await id.fill('2147483648');
  await page.getByRole('button', { name: 'Find player', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a positive Start.gg player ID');
  expect(lookups).toHaveLength(2);
  await id.fill('101'); await page.getByRole('button', { name: 'Find player', exact: true }).click();
  await expect(page.getByText('No entrant matches this player in the selected event.')).toBeVisible();
  expect(lookups[2]).toEqual({ tournamentSlug: testEventSlug, startggPlayerId: 101 });
  await page.getByLabel('Start.gg tournament or event URL').fill('tournament/another');
  await expect(page.getByLabel('Game event', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Generate snapshot', exact: true })).toHaveCount(0);
  await expect(id).toHaveValue('101');
});

test('unassigned and unseeded pools remain empty; captures replace the current path after a loss and retain round-robin matches', async ({ page }) => {
  const data = await setup(page);
  data.watch = testWatch({ snapshot: testSnapshot({ state: 'AwaitingAssignment', phaseId: null, phaseGroupId: null,
    phaseName: null, poolName: null, bracketType: null, path: [], players: [testPlayer()] }) });
  await page.goto(watchUrl);
  await expect(page.getByText('Awaiting pool assignment', { exact: true })).toBeVisible();
  await expect(page.getByText('Next opponent', { exact: true })).toHaveCount(0);
  data.watch = testWatch({ snapshot: testSnapshot({ state: 'AwaitingSeeding', path: [], players: [testPlayer()] }) });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.getByText('Awaiting seeding', { exact: true })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
  data.watch = testWatch({ snapshot: testSnapshot({ state: 'Scheduled' }) });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.getByText('Next opponent', { exact: true })).toBeVisible();
  await expect(page.locator('.focal-player .state')).toHaveText('Scheduled');
  await expect(page.getByText(/Snapshot captured|Published bracket start/)).toHaveCount(0);
  const losers = testSnapshot({ snapshotId: 'losers-capture' });
  losers.path = [{ ...losers.path[0], playerLink: 102, entrantId: 22, gamerTag: 'Losers rival', pathSetId: 'losers-1' }];
  losers.players = [testPlayer(), testPlayer(102, 'Losers rival')];
  data.watch = testWatch({ snapshot: losers });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.getByRole('article', { name: 'Losers rival player card' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Rival player card', exact: true })).toHaveCount(0);
  const robin = testSnapshot({ bracketType: 'ROUND_ROBIN' });
  robin.path.push({ ...robin.path[0], pathStep: 2, pathSetId: 'match-2', playerLink: 102, entrantId: 22, gamerTag: 'Second rival' });
  robin.players.push(testPlayer(102, 'Second rival'));
  data.watch = testWatch({ snapshot: robin });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(page.getByRole('heading', { name: 'Competitor Path' })).toBeVisible();
  await expect(page.getByText('Remaining scheduled matches in this pool.')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(page.getByText('Scheduled opponent', { exact: true })).toBeVisible();
});


test('completed history keeps rematches, readable dossiers and legacy compatibility on desktop and mobile', async ({ page }) => {
  const data = await setup(page, false);
  const snapshot = testCompletedSnapshot(); data.watch = testWatch({ snapshot, rounds: [snapshot] });
  await page.goto(watchUrl);
  await expect(page.locator('.played-sets li')).toHaveCount(8);
  const carousel = page.getByRole('region', { name: 'Competitor Path' });
  await expect(carousel.getByRole('article')).toHaveCount(3);
  await expect(page.locator('.run-record')).toContainText('7 wins · 1 loss · 8 completed sets');
  await expect(page.locator('.focal-player .state')).toHaveText('Completed');
  await expect(page.getByText(/Snapshot captured|Published bracket start|This run is complete/)).toHaveCount(0);
  await expect(carousel.getByText('Played opponent', { exact: true })).toHaveCount(3);
  await expect(page.getByText('Next opponent', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/history-contract-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(carousel.locator('.slide')).toHaveCount(1);
  const visitedSets: string[] = [], visitedPlayers: string[] = [];
  for (let i = 0; i < 8; i++) {
    await expect(carousel.locator('.position')).toHaveText(`${i + 1} of 8`);
    visitedSets.push((await carousel.locator('.slide').getAttribute('data-set-id'))!);
    visitedPlayers.push((await carousel.locator('.slide').getAttribute('data-player-id'))!);
    if (i < 7) await carousel.getByRole('button', { name: 'Next competitor' }).click();
  }
  expect(visitedSets).toEqual(Array.from({ length: 8 }, (_, i) => String(1000 + i)));
  expect(new Set(visitedPlayers).size).toBe(6); expect(visitedPlayers.filter(id => id === '103')).toHaveLength(3);
  await expect(carousel.getByRole('button', { name: 'Next competitor' })).toBeDisabled();
  await expect(carousel.getByRole('link', { name: 'Grand Final Reset' })).toHaveAttribute('href', /\/set\/1007$/);
  await expect(carousel.getByText('Completion time not reported', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/history-contract-mobile.png', fullPage: true });
  expect(data.posts).toHaveLength(0); expect(data.csrf).toBe(0);
  const legacy = testSnapshot({ state: 'Completed', path: [] }); data.watch = testWatch({ snapshot: legacy, rounds: [legacy] });
  await page.reload(); await expect(page.getByText(/Played-set history was not captured/)).toBeVisible();
  for (const playedSets of [null, undefined]) {
    const unknown = { ...legacy, playedSetsStatus: 'Complete' as const, playedSets };
    data.watch = testWatch({ snapshot: unknown, rounds: [unknown] });
    await page.reload();
    await expect(page.getByText(/Played-set history was not captured/)).toBeVisible();
    await expect(page.getByText(/No completed head-to-head sets/)).toHaveCount(0);
  }
  const empty = { ...legacy, playedSetsStatus: 'Complete' as const, playedSets: [] }; data.watch = testWatch({ snapshot: empty, rounds: [empty] });
  await page.reload(); await expect(page.getByText(/No completed head-to-head sets/)).toBeVisible();
  expect(data.posts).toHaveLength(0);
});

test('Blended row aligns snapshot controls beside the tracked player and preserves three-card browsing across unchanged reads', async ({ page }) => {
  const data = await setup(page, false), snapshot = testCarouselSnapshot();
  data.watch = testWatch({ snapshot, rounds: [snapshot] });
  await page.goto(watchUrl);
  const carousel = page.getByRole('region', { name: 'Competitor Path' });
  await expect(carousel).toHaveAttribute('data-direction', 'horizontal');
  await expect(carousel.locator('.slide')).toHaveCount(3);
  await expect(carousel.locator('.position')).toHaveText('1–3 of 7');
  const focal = await page.locator('.focal-player article').boundingBox(), row = await carousel.locator('.cards').boundingBox();
  const controls = (await page.getByRole('region', { name: 'Snapshot controls' }).boundingBox())!;
  expect(controls.width).toBeGreaterThanOrEqual(340);
  expect((await page.getByLabel('Public snapshot link').boundingBox())!.width).toBeGreaterThan(300);
  expect(Math.abs(focal!.y - controls.y)).toBeLessThanOrEqual(1);
  expect(focal!.x).toBeGreaterThan(controls.x + controls.width);
  expect(focal!.width).toBeGreaterThan(controls.width);
  expect(row!.width).toBeGreaterThanOrEqual(focal!.width + controls.width);
  expect(focal!.y + focal!.height).toBeLessThan(row!.y);
  expect(focal!.height).toBeLessThan(350);
  expect(row!.y - (focal!.y + focal!.height)).toBeLessThan(180);
  const followed = page.locator('.focal-player');
  await expect(followed.getByRole('heading', { name: snapshot.eventName, exact: true })).toBeVisible();
  await expect(followed.locator('.summary-games .games li')).toHaveCount(3);
  await expect(followed.locator('.summary-games')).toBeVisible();
  await expect(followed.locator('.placements')).not.toBeVisible();
  await followed.getByText('Player history', { exact: true }).click();
  await expect(followed.locator('.placements')).toBeVisible();
  await expect(followed.locator('.placements li')).toHaveCount(5);
  await followed.getByText('Player history', { exact: true }).click();
  const opponent = carousel.locator('article').first(), neighbour = carousel.locator('article').nth(1);
  await expect(opponent.locator('.summary-games')).toBeVisible();
  await expect(opponent.locator('.placements')).not.toBeVisible();
  await expect(opponent.locator('footer')).not.toBeVisible();
  const collapsedHeight = (await opponent.boundingBox())!.height, neighbourHeight = (await neighbour.boundingBox())!.height;
  await opponent.getByText('Player history', { exact: true }).click();
  await expect(opponent.locator('.placements li')).toHaveCount(5);
  await expect(opponent.locator('.placements')).toBeVisible();
  await expect(opponent.locator('footer')).toBeVisible();
  expect((await opponent.boundingBox())!.height).toBeGreaterThan(collapsedHeight);
  expect(Math.abs((await neighbour.boundingBox())!.height - neighbourHeight)).toBeLessThanOrEqual(1);
  await opponent.getByText('Player history', { exact: true }).click();
  const cards = await carousel.locator('.slide').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON()));
  expect(Math.abs(cards[0].y - cards[2].y)).toBeLessThan(1);
  expect(cards[0].right).toBeLessThan(cards[1].left);
  expect(await carousel.locator('article').first().evaluate(element => getComputedStyle(element).boxShadow)).not.toBe('none');
  await expect(carousel.getByText('Current round not published', { exact: true })).toHaveCount(3);
  await expect(carousel.getByText('Players to beat are not yet confirmed.', { exact: true })).toHaveCount(2);
  await expect(carousel.getByText(/Winner of Set|Path step|Option \d/)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/blended-row-desktop.png', fullPage: true });
  const next = carousel.getByRole('button', { name: 'Next competitor' });
  await next.focus(); await next.press('Enter');
  await expect(carousel.locator('.position')).toHaveText('2–4 of 7');
  await expect(next).toBeFocused();
  await expect(carousel.getByText('Next opponent', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(carousel.locator('.position')).toHaveText('2–4 of 7');
  for (let i = 0; i < 3; i++) await next.click();
  await expect(carousel.locator('.position')).toHaveText('5–7 of 7');
  await expect(next).toBeDisabled();
  await expect(carousel.getByRole('article', { name: 'Missing dossier player card' })).toContainText('Player history unavailable');
  const refreshed = { ...snapshot, snapshotId: 'refreshed-carousel' };
  data.watch = testWatch({ snapshot: refreshed, rounds: [refreshed] });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(carousel.locator('.position')).toHaveText('1–3 of 7');
  expect(data.posts).toHaveLength(0); expect(data.csrf).toBe(0);
});

test('mobile carousel moves vertically using arrows and a gesture strip without capturing page scrolling', async ({ page }) => {
  const data = await setup(page, false), snapshot = testCarouselSnapshot();
  data.watch = testWatch({ snapshot, rounds: [snapshot] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(watchUrl);
  const carousel = page.getByRole('region', { name: 'Competitor Path' });
  await expect(carousel).toHaveAttribute('data-direction', 'vertical');
  await expect(carousel.locator('.slide')).toHaveCount(1);
  await expect(carousel.locator('.position')).toHaveText('1 of 7');
  const next = carousel.getByRole('button', { name: 'Next competitor' });
  const previous = carousel.getByRole('button', { name: 'Previous competitor' });
  await expect(previous).toBeDisabled();
  await expect(previous).toHaveText('↑'); await expect(next).toHaveText('↓');
  await expect(page.locator('.focal-player .history')).not.toHaveAttribute('open');
  await expect(page.locator('.focal-player .summary-games')).toBeVisible();
  await expect(carousel.locator('.history')).not.toHaveAttribute('open');
  await expect(carousel.locator('.summary-games')).toBeVisible();
  await next.click(); await expect(carousel.locator('.position')).toHaveText('2 of 7');
  expect(await carousel.locator('.cards').evaluate(element => element.getAnimations().length)).toBe(0);
  const swipe = carousel.locator('.swipe'); await swipe.scrollIntoViewIfNeeded();
  const handle = (await swipe.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down(); await page.mouse.move(handle.x + handle.width / 2, handle.y - 60, { steps: 8 }); await page.mouse.up();
  await expect(carousel.locator('.position')).toHaveText('3 of 7');
  await expect(carousel.locator('.slide')).toHaveAttribute('data-player-id', '103');
  await expect(carousel.locator('.history')).not.toHaveAttribute('open');
  await carousel.locator('.history summary').click();
  await expect(carousel.locator('.history')).toHaveAttribute('open', '');
  expect(await carousel.locator('.slide').evaluate(element => getComputedStyle(element).touchAction)).not.toBe('none');
  await carousel.locator('.portrait').scrollIntoViewIfNeeded();
  const portrait = (await carousel.locator('.portrait').boundingBox())!, beforeScroll = await page.evaluate(() => scrollY);
  await page.mouse.move(portrait.x + 10, portrait.y + 10); await page.mouse.wheel(0, 180);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(beforeScroll);
  await expect(carousel.locator('.position')).toHaveText('3 of 7');
  await carousel.locator('.history summary').click();
  await page.screenshot({ path: 'test-results/blended-row-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(carousel.locator('.slide')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.clock.install(); await page.clock.fastForward(60_000);
  await expect(carousel.locator('.position')).toHaveText('3 of 7');
  expect(data.posts).toHaveLength(0); expect(data.csrf).toBe(0);
});

test('active snapshots can browse played sets, and terminal captures replace hypothetical opponents', async ({ page }) => {
  const data = await setup(page, false), finished = testCompletedSnapshot();
  const snapshot = { ...testCarouselSnapshot(), playedSetsStatus: finished.playedSetsStatus, playedSets: finished.playedSets };
  data.watch = testWatch({ snapshot, rounds: [snapshot] }); await page.goto(watchUrl);
  const carousel = page.getByRole('region', { name: 'Competitor Path' });
  await carousel.getByRole('button', { name: 'Played opponents' }).click();
  await expect(carousel.locator('.position')).toHaveText('1–3 of 8');
  await expect(carousel.locator('.slide').first()).toHaveAttribute('data-set-id', '1000');
  await carousel.getByRole('button', { name: 'Upcoming opponents' }).click();
  await expect(carousel.locator('.position')).toHaveText('1–3 of 7');
  data.watch = testWatch({ snapshot: { ...finished, snapshotId: 'finished', path: snapshot.path } });
  await page.getByRole('button', { name: 'Check saved snapshot' }).click();
  await expect(carousel.locator('.position')).toHaveText('1–3 of 8');
  await expect(carousel.getByRole('group', { name: 'Competitor view' })).toHaveCount(0);
  await expect(carousel.getByText('Current round not published', { exact: true })).toHaveCount(0);
  await expect(carousel.getByText('Next opponent', { exact: true })).toHaveCount(0);
});
