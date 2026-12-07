import { expect, Locator, Page, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { LeagueScheduleDto, LeagueStandingsDto } from '../../src/app/services/league.models';
import { expectInitialRows } from './layout-assertions';

const leagueId = 900023;
const endpoint = `/api/leagues/${leagueId}/standings`;
const metadata = (id = leagueId) => ({ leagueId: id, leagueName: `Synthetic League ${id}`, orgId: 1,
  game: 33945, startDate: '2026-11-27', endDate: null, lastUpdate: null, isActive: true });

function player(id: number, name: string, overrides: Partial<LeagueStandingsDto['games'][number]['players'][number]> = {}) {
  return { playerId: id, playerName: name, rank: 1, currentScore: 31, previousScore: 40,
    scoreChange: -9, scoringResultCount: 2, countedTournamentIds: [9902, 9901],
    lastResultUpdatedAt: '2026-11-27T15:00:00Z', ...overrides };
}

function publication(overrides: Partial<LeagueStandingsDto> = {}): LeagueStandingsDto {
  return { leagueId, revision: 17, calculatedAt: '2026-12-06T18:30:00Z', freshness: 'current', isBaseline: false,
    policy: { version: 'best-results-v1', resultsPerPlayerPerGame: 7, ranking: 'competition' },
    games: [
      { gameId: 33945, players: [
        player(1, 'Zulu server first'),
        player(2, 'Alpha tied second', { previousScore: 31, scoreChange: 0 }),
        player(3, 'Ranked zero', { rank: 3, currentScore: 0, previousScore: -2, scoreChange: 2,
          scoringResultCount: 1, countedTournamentIds: [9903], lastResultUpdatedAt: null }),
        player(4, 'Negative score', { rank: 4, currentScore: -8, previousScore: -6, scoreChange: -2,
          scoringResultCount: 1, countedTournamentIds: [9904] }),
        player(5, 'Cleared scope', { rank: null, currentScore: 0, previousScore: 70, scoreChange: -70,
          scoringResultCount: 0, countedTournamentIds: [], lastResultUpdatedAt: null })
      ] },
      { gameId: 43868, players: [player(1, 'Zulu server first', { currentScore: 93, previousScore: 87, scoreChange: 6 })] },
      { gameId: null, players: [player(6, 'Unassigned entrant')] },
      { gameId: 987654, players: [player(7, 'Unknown game entrant')] }
    ],
    // Deliberately different from per-game deltas. This compatibility field must
    // never populate a game-table change or trigger client-side scoring.
    leagueTotals: [{ scope: 'wholeLeague', playerId: 1, currentScore: 124, previousScore: -875, scoreChange: 999 }],
    ...overrides };
}

function scheduledEvents(): LeagueScheduleDto[] {
  const starts = ['2026-11-27T18:00:00Z', ...Array.from({ length: 27 }, (_, index) =>
    `2027-01-${String(index + 1).padStart(2, '0')}T18:00:00Z`), null, 'not-a-date', '0001-01-01T00:00:00'];
  return starts.map((startTime, index) => ({ leagueId, tournamentLinkId: 10000 + index,
    tournamentName: index < 28 ? `Dated tournament ${index + 1}` : `Undated tournament ${index + 1}`,
    urlSlug: null, gameId: 33945, startTime, entrantsNum: 64, playerIds: [],
    lastUpdated: null, viewershipUrls: [] }));
}

async function setup(page: Page) {
  const state = { response: publication() as unknown, status: 200, scheduleStatus: 200,
    schedule: [] as LeagueScheduleDto[], scheduleGate: undefined as Promise<void> | undefined,
    requested: [] as Array<{ method: string; path: string; query: string; csrf: boolean }>,
    unexpected: [] as string[], gate: undefined as Promise<void> | undefined };
  // Never let a missing fixture escape to the configured proxy or a remote API.
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (!path.startsWith('/api/')) return route.continue();
    state.requested.push({ method: request.method(), path, query: url.search,
      csrf: !!request.headers()['x-csrf-token'] });
    if (path === '/api/user/Session') return route.fulfill({ status: 401, json: {} });
    if (path === '/api/leagues/GetAvailableLeagues') return route.fulfill({ json: [metadata(), metadata(900024)] });
    if (path === '/api/leagues/GetLeaguesByLeagueIds') {
      const id = Number(url.searchParams.get('leagueIds'));
      return route.fulfill({ json: [metadata(id)] });
    }
    if (path === '/api/leagues/GetLeagueTournamentSchedule') {
      const response = structuredClone(state.schedule), status = state.scheduleStatus, gate = state.scheduleGate;
      if (gate) await gate;
      return route.fulfill({ status, json: status === 200 ? response : {} });
    }
    if (path === endpoint) {
      const response = structuredClone(state.response), status = state.status, gate = state.gate;
      if (gate) await gate;
      return route.fulfill({ status, json: response });
    }
    if (path === '/api/leagues/900024/standings') {
      return route.fulfill({ json: publication({ leagueId: 900024, games: [], leagueTotals: [] }) });
    }
    state.unexpected.push(`${request.method()} ${path}`);
    return route.fulfill({ status: 404, json: {} });
  });
  return state;
}

function standings(page: Page) { return page.getByRole('region', { name: 'Standings', exact: true }); }
function scrollBody(page: Page, name: 'Scheduled tournaments' | 'Published standings') {
  return page.getByRole('region', { name, exact: true });
}
async function settleKeyboardScroll(body: Locator) {
  let previous = -1, stable = 0;
  await expect.poll(async () => {
    const top = await body.evaluate(el => el.scrollTop);
    stable = top === previous ? stable + 1 : 0; previous = top;
    return stable;
  }, { intervals: [100], timeout: 3000 }).toBeGreaterThanOrEqual(2);
}
function gameTable(page: Page, name = 'Guilty Gear Strive') {
  return standings(page).getByRole('region', { name: `${name} standings table`, exact: true });
}
function row(page: Page, name: string, game = 'Guilty Gear Strive') {
  return gameTable(page, game).getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
}
function expectReadOnly(state: Awaited<ReturnType<typeof setup>>) {
  expect(state.unexpected).toEqual([]);
  const reads = state.requested.filter(request => request.path.endsWith('/standings'));
  expect(reads.length).toBeGreaterThan(0);
  expect(reads.every(request => request.method === 'GET' && request.query === '' && !request.csrf)).toBe(true);
  expect(state.requested.some(request => /GetLeaderboardResultsByLeagueId|UpdateLeaderboardStandingsLeague/.test(request.path))).toBe(false);
}

test('renders published values and server ordering, with desktop/mobile keyboard table access', async ({ page }) => {
  const state = await setup(page);
  await page.goto(`/leaderboards/${leagueId}`);
  const panel = standings(page), table = gameTable(page);
  await expect(panel).toContainText('Best 7');
  await expect(panel).toContainText('Publication revision 17');
  const publishedAt = panel.locator('time[datetime="2026-12-06T18:30:00.000Z"]');
  await expect(publishedAt).toHaveText('Dec 6, 2026, 10:30:00 AM');
  await expect(table.getByRole('rowheader')).toHaveText([
    'Zulu server first', 'Alpha tied second', 'Ranked zero', 'Negative score', 'Cleared scope'
  ]);
  await expect(row(page, 'Zulu server first').getByRole('cell').nth(0)).toHaveText('1');
  await expect(row(page, 'Zulu server first').getByRole('cell').nth(1)).toHaveText(/^31\s*Previous: 40$/);
  await expect(row(page, 'Zulu server first').getByRole('cell').nth(3)).toHaveText('-9');
  await expect(row(page, 'Alpha tied second').getByRole('cell').nth(0)).toHaveText('1');
  await expect(row(page, 'Alpha tied second').getByRole('cell').nth(3)).toHaveText('0');
  await expect(row(page, 'Ranked zero').getByRole('cell').nth(0)).toHaveText('3');
  await expect(row(page, 'Ranked zero').getByRole('cell').nth(1)).toHaveText(/^0\s*Previous: -2$/);
  await expect(row(page, 'Ranked zero').getByRole('cell').nth(3)).toHaveText('+2');
  await expect(row(page, 'Ranked zero').getByRole('cell').last()).toHaveText('Unavailable');
  await expect(row(page, 'Negative score').getByRole('cell').nth(1)).toHaveText(/^-8\s*Previous: -6$/);
  await expect(row(page, 'Cleared scope')).toContainText('Unranked');
  await expect(row(page, 'Cleared scope')).toContainText('Cleared');
  await expect(row(page, 'Cleared scope').getByRole('cell').nth(3)).toHaveText('-70');
  await expect(row(page, 'Zulu server first', 'Street Fighter 6').getByRole('cell').nth(3)).toHaveText('+6');
  await expect(gameTable(page, 'Unassigned game')).toBeVisible();
  await expect(gameTable(page, 'Game 987654')).toBeVisible();
  await expect(panel).not.toContainText('999');
  const resultDetails = row(page, 'Zulu server first').locator('details');
  await resultDetails.locator('summary').click();
  await expect(resultDetails).toContainText('9902');
  await expect(resultDetails).toContainText('9901');
  await expect(row(page, 'Zulu server first')).toContainText('Nov 27, 2026, 7:00:00 AM');
  await page.screenshot({ path: 'tmp/standings-review/synthetic-desktop.png', fullPage: true });

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await table.focus();
    await expect(table).toBeFocused();
    const body = scrollBody(page, 'Published standings');
    expect(await body.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await table.press('ArrowRight');
    await expect.poll(() => body.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await page.screenshot({ path: `tmp/standings-review/synthetic-mobile-${width}.png`, fullPage: true });
  }
  const prior = JSON.stringify(state.response);
  const before = state.requested.filter(request => request.path === endpoint).length;
  await panel.getByRole('button', { name: 'Refresh standings', exact: true }).click();
  await expect(row(page, 'Zulu server first').getByRole('cell').nth(3)).toHaveText('-9');
  expect(state.requested.filter(request => request.path === endpoint)).toHaveLength(before + 1);
  expect(JSON.stringify(state.response)).toBe(prior);
  await expect(panel).toContainText('Publication revision 17');
  await expect(publishedAt).toHaveText('Dec 6, 2026, 10:30:00 AM');
  expectReadOnly(state);
});

test('distinguishes unpublished, published empty, pending last publication and baseline nulls', async ({ page }) => {
  const state = await setup(page);
  state.response = publication({ revision: null, calculatedAt: null, freshness: 'pending', isBaseline: false, games: [], leagueTotals: [] });
  await page.goto(`/leaderboards/${leagueId}`);
  const panel = standings(page), refresh = panel.getByRole('button', { name: 'Refresh standings', exact: true });
  await expect(panel).toContainText('Awaiting publication');
  await expect(panel).not.toContainText('No standings in this publication.');
  await expect(panel.getByRole('table')).toHaveCount(0);

  state.response = publication({ games: [], leagueTotals: [] });
  await refresh.click();
  await expect(panel).toContainText('No standings in this publication.');
  await expect(panel).toContainText('17');
  await expect(panel).not.toContainText('Awaiting publication');
  state.response = publication({ freshness: 'pending', games: [], leagueTotals: [] });
  await refresh.click();
  await expect(panel).toContainText('Update pending');
  await expect(panel).toContainText('No standings in this publication.');

  const baseline = publication({ isBaseline: true });
  baseline.games.forEach(game => game.players.forEach(entry => { entry.previousScore = null; entry.scoreChange = null; }));
  baseline.leagueTotals.forEach(entry => { entry.previousScore = null; entry.scoreChange = null; });
  state.response = baseline;
  await refresh.click();
  await expect(panel).toContainText('Baseline publication. Previous scores and changes are unavailable.');
  await expect(row(page, 'Zulu server first').getByRole('cell').nth(3)).not.toHaveText('0');
  state.response = publication({ freshness: 'pending' });
  await refresh.click();
  await expect(panel).toContainText('Update pending');
  await expect(row(page, 'Zulu server first').getByRole('cell').nth(3)).toHaveText('-9');
  await expect(panel).not.toContainText('Baseline publication.');
  expectReadOnly(state);
});

test('keeps malformed and HTTP errors distinct from emptiness and retries only the failed section', async ({ page }) => {
  const state = await setup(page);
  state.scheduleStatus = 503;
  await page.goto(`/leaderboards/${leagueId}`);
  const panel = standings(page), schedule = page.getByRole('region', { name: 'Schedule', exact: true });
  await expect(schedule.getByRole('alert')).toBeVisible();
  await expect(row(page, 'Zulu server first')).toBeVisible();
  const initialReads = state.requested.filter(request => request.path === endpoint).length;
  state.scheduleStatus = 200;
  await schedule.getByRole('button', { name: 'Retry schedule', exact: true }).click();
  await expect(schedule.getByRole('status')).toContainText('No tournaments');
  expect(state.requested.filter(request => request.path === endpoint)).toHaveLength(initialReads);

  const scheduleReads = state.requested.filter(request => request.path.endsWith('GetLeagueTournamentSchedule')).length;
  for (const status of [404, 429, 503]) {
    state.status = status;
    await panel.getByRole('button', { name: 'Refresh standings', exact: true }).click();
    await expect(panel.getByRole('alert')).toBeVisible();
    if (status === 404) await expect(panel.getByRole('alert')).toContainText('unavailable');
    if (status === 429) await expect(panel.getByRole('alert')).toContainText('Wait a moment');
    await expect(panel).not.toContainText('No standings in this publication.');
    await expect(panel).not.toContainText('Awaiting publication');
    state.status = 200;
    await panel.getByRole('button', { name: 'Retry standings', exact: true }).click();
    await expect(row(page, 'Zulu server first')).toBeVisible();
  }
  state.response = { ...publication(), games: undefined };
  await panel.getByRole('button', { name: 'Refresh standings', exact: true }).click();
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(panel).not.toContainText('No standings in this publication.');
  state.response = publication();
  let release!: () => void;
  state.gate = new Promise<void>(resolve => release = resolve);
  await panel.getByRole('button', { name: 'Retry standings', exact: true }).click();
  await expect(panel.getByRole('status')).toContainText('Loading standings');
  await expect(panel.getByRole('button', { name: 'Refresh standings', exact: true })).toBeDisabled();
  release(); state.gate = undefined;
  await expect(row(page, 'Zulu server first')).toBeVisible();
  expect(state.requested.filter(request => request.path.endsWith('GetLeagueTournamentSchedule'))).toHaveLength(scheduleReads);
  expectReadOnly(state);
});

test('discarded standings cannot appear after leaving a league with a pending read', async ({ page }) => {
  const state = await setup(page);
  let release!: () => void;
  state.gate = new Promise<void>(resolve => release = resolve);
  await page.goto(`/leaderboards/${leagueId}`);
  await expect(standings(page).getByRole('status')).toContainText('Loading standings');
  await page.getByRole('link', { name: '← League catalogue', exact: true }).click();
  await page.getByRole('link', { name: 'Synthetic League 900024', exact: true }).click();
  await expect(page).toHaveURL(/leaderboards\/900024$/);
  await expect(standings(page)).toContainText('No standings in this publication.');
  release(); state.gate = undefined;
  await expect(standings(page)).not.toContainText('Zulu server first');
  await expect(page.getByRole('heading', { name: 'Synthetic League 900024', exact: true })).toBeVisible();
  expectReadOnly(state);
});

test('keeps three events and five standings visible in fixed independent scroll panels', async ({ page }) => {
  const state = await setup(page);
  state.schedule = scheduledEvents();
  state.response = publication({ games: [{ gameId: 33945, players: Array.from({ length: 28 }, (_, index) =>
    player(100 + index, `Published player ${index + 1}`, { rank: index + 1, currentScore: 200 - index })) }] });
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto(`/leaderboards/${leagueId}`);
  const schedule = page.getByRole('region', { name: 'Schedule', exact: true });
  const scheduleBody = scrollBody(page, 'Scheduled tournaments'), standingsBody = scrollBody(page, 'Published standings');
  await expect(schedule.getByRole('rowheader')).toHaveText(Array.from({ length: 28 }, (_, index) => `Dated tournament ${index + 1}`));
  await expect(schedule).not.toContainText('Undated tournament');
  await expect(schedule).not.toContainText('To be announced');
  await expect(schedule.getByRole('row').nth(1)).toContainText('Started');
  await expect(gameTable(page).getByRole('rowheader')).toHaveCount(28);
  await mkdir('tmp/league-layout-review', { recursive: true });
  const layouts: Array<Record<string, unknown>> = [];
  for (const width of [1920, 1366, 390, 320]) {
    const desktop = width > 600, scheduleHeight = desktop ? 280 : 480, standingsHeight = desktop ? 500 : 640;
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await page.setViewportSize({ width, height: desktop ? 900 : 844 });
    await scheduleBody.evaluate(el => el.scrollTo(0, 0));
    await standingsBody.evaluate(el => el.scrollTo(0, 0));
    await page.evaluate(() => scrollTo(0, 0));
    await expect(scheduleBody).toHaveCSS('height', `${scheduleHeight}px`);
    await expect(standingsBody).toHaveCSS('height', `${standingsHeight}px`);
    const left = (await schedule.boundingBox())!, right = (await standings(page).boundingBox())!;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(overflow).toBe(false);
    expect(right.y).toBeGreaterThanOrEqual(left.y + left.height);
    expect(Math.abs(left.x - right.x)).toBeLessThan(1);
    expect(Math.abs(left.width - right.width)).toBeLessThan(1);
    const initialSchedule = await expectInitialRows(scheduleBody, 3);
    const initialStandings = await expectInitialRows(standingsBody, 5);
    expect(await scheduleBody.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
    expect(await standingsBody.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
    await page.screenshot({ path: `tmp/league-layout-review/synthetic-${width}.png`, fullPage: true });
    if (!desktop) await page.locator('.league-data-grid').screenshot({ path: `tmp/league-layout-review/synthetic-panels-${width}.png` });
    // Keyboard scrolling in one pane must leave its neighbour and fixed heading untouched.
    await scheduleBody.focus();
    await expect(scheduleBody).toBeFocused();
    await scheduleBody.press('PageDown');
    await expect.poll(() => scheduleBody.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await settleKeyboardScroll(scheduleBody);
    expect(await standingsBody.evaluate(el => el.scrollTop)).toBe(0);
    const scheduleScroll = await scheduleBody.evaluate(el => el.scrollTop);
    await standingsBody.focus();
    await expect(standingsBody).toBeFocused();
    await standingsBody.press('PageDown');
    await expect.poll(() => standingsBody.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await settleKeyboardScroll(standingsBody);
    expect(await scheduleBody.evaluate(el => el.scrollTop)).toBe(scheduleScroll);
    await expect(scheduleBody).toHaveCSS('height', `${scheduleHeight}px`);
    await expect(standingsBody).toHaveCSS('height', `${standingsHeight}px`);
    if (!desktop) {
      const table = gameTable(page);
      await table.focus(); await table.press('ArrowRight');
      await expect.poll(() => standingsBody.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
      // Horizontal controls belong to the fixed pane, not the bottom of every row.
      await expect(table).toHaveCSS('overflow-x', 'visible');
    }
    layouts.push({ width, scheduleHeight, standingsHeight, documentOverflow: overflow, schedule: left, standings: right,
      initialSchedule, initialStandings, independentKeyboardScroll: true });
  }

  await page.setViewportSize({ width: 1366, height: 900 });
  // Refreshes do not collapse either body while loading, empty or failed.
  let releaseSchedule!: () => void, releaseStandings!: () => void;
  state.schedule = scheduledEvents().slice(28);
  state.scheduleGate = new Promise<void>(resolve => releaseSchedule = resolve);
  state.gate = new Promise<void>(resolve => releaseStandings = resolve);
  state.response = publication({ games: [], leagueTotals: [] });
  await schedule.getByRole('button', { name: 'Refresh schedule', exact: true }).click();
  await standings(page).getByRole('button', { name: 'Refresh standings', exact: true }).click();
  await expect(scheduleBody.getByRole('status')).toContainText('Loading schedule');
  await expect(standingsBody.getByRole('status')).toContainText('Loading standings');
  await expect(scheduleBody).toHaveCSS('height', '280px');
  await expect(standingsBody).toHaveCSS('height', '500px');
  releaseSchedule(); releaseStandings(); state.scheduleGate = undefined; state.gate = undefined;
  await expect(scheduleBody.getByRole('status')).toHaveText('No tournaments with announced dates are available for this league yet.');
  await expect(standingsBody).toContainText('No standings in this publication.');
  await expect(schedule.getByRole('table')).toHaveCount(0);
  await expect(scheduleBody).toHaveCSS('height', '280px');
  await expect(standingsBody).toHaveCSS('height', '500px');
  state.scheduleStatus = 503; state.status = 503;
  await schedule.getByRole('button', { name: 'Refresh schedule', exact: true }).click();
  await standings(page).getByRole('button', { name: 'Refresh standings', exact: true }).click();
  await expect(scheduleBody.getByRole('alert')).toBeVisible();
  await expect(standingsBody.getByRole('alert')).toBeVisible();
  await expect(scheduleBody).toHaveCSS('height', '280px');
  await expect(standingsBody).toHaveCSS('height', '500px');
  expectReadOnly(state);
  await writeFile('tmp/league-layout-review/synthetic-evidence.json', JSON.stringify({
    source: 'Synthetic intercepted API fixtures; no Provider calls or writes.', datedEvents: 28,
    hiddenUndatedCases: ['null', 'invalid string', '0001 default timestamp'], layouts,
    fixedHeightStates: ['populated', 'loading', 'published empty', 'all dates unavailable', '503 failure'],
    apiWrites: state.requested.filter(request => request.method !== 'GET')
  }, null, 2));
});
