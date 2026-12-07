import { expect } from '@playwright/test';
import { api, test } from './test-support';
import { LeagueStandingsDto } from '../../src/app/services/league.models';

test.use({ timezoneId: 'America/Los_Angeles' });

test('league dates, published multi-game standings and independent section recovery work against the local API', async ({ page, browser }) => {
  await page.goto('/leaderboards');
  expect((await api(page, '/_local/messages')).status).toBe(200);
  // These fixtures must first be published by the authorized local backend
  // operator. Automatic scoring is disabled in that environment. This read-only
  // test must not turn missing setup into an Admin write or use QA as a fallback.
  const published = await api<LeagueStandingsDto>(page, '/api/leagues/900023/standings');
  const empty = await api<LeagueStandingsDto>(page, '/api/leagues/900024/standings');
  expect(published.status).toBe(200); expect(empty.status).toBe(200);
  expect(published.data.revision, 'Publish disposable local league 900023 with the existing Admin/CSRF command before running this test.').not.toBeNull();
  expect(empty.data.revision, 'Publish disposable local league 900024 with the existing Admin/CSRF command before running this test.').not.toBeNull();
  const publishedAce = published.data.games.find(game => game.gameId === 33945)?.players.find(player => player.playerName === 'Local Ace');
  expect(publishedAce).toBeDefined();
  const catalogue = page.getByRole('region', { name: 'League catalogue', exact: true });
  const leagueRow = catalogue.getByRole('row').filter({ hasText: 'Local Multi-game League' });
  await expect(leagueRow).toContainText('Nov 27, 2026');
  await leagueRow.getByRole('link').click();
  await expect(page).toHaveURL(/leaderboards\/900023$/);
  const detail = page.locator('app-league-details');
  const schedule = detail.getByRole('region', { name: 'Schedule', exact: true });
  const standings = detail.getByRole('region', { name: 'Standings', exact: true });
  await expect(detail.locator('time[datetime="2026-11-27"]')).toHaveText('Nov 27, 2026');
  const firstBracket = schedule.getByRole('row').filter({ has: page.locator('a[href$="strive-one"]') });
  await expect(firstBracket).toContainText('Nov 27, 2026, 6:00:00 PM');
  await expect(schedule.getByText('To be announced', { exact: true })).toHaveCount(0);
  expect(await schedule.locator('tbody tr').evaluateAll(rows => rows.every(row => !!row.querySelector('time[datetime]')))).toBe(true);
  await expect(firstBracket.getByRole('cell').last()).toHaveText('0');
  const strive = standings.getByRole('region', { name: 'Guilty Gear Strive standings table' });
  const ace = strive.getByRole('row').filter({ hasText: 'Local Ace' });
  await expect(ace.getByRole('cell').nth(0)).toHaveText(String(publishedAce!.rank));
  await expect(ace.getByRole('cell').nth(1)).toHaveText(new RegExp('^' + publishedAce!.currentScore + '\\s*Previous: ' + (publishedAce!.previousScore ?? 'Unavailable') + '$'));
  await expect(ace.getByRole('cell').nth(2)).toContainText(`${publishedAce!.scoringResultCount} results`);
  if (publishedAce!.scoreChange === null) {
    await expect(ace.getByRole('cell').nth(3)).not.toHaveText('0');
    if (published.data.isBaseline) await expect(standings).toContainText('Baseline publication');
  } else {
    await expect(ace.getByRole('cell').nth(3)).toHaveText(`${publishedAce!.scoreChange > 0 ? '+' : ''}${publishedAce!.scoreChange}`);
  }
  await expect(ace.getByRole('cell').last()).toHaveText('Nov 27, 2026, 7:00:00 AM');
  await expect(strive.getByRole('row').filter({ hasText: 'Local Rival' }).getByRole('cell').first()).toHaveText('1');
  const publishedSf6Ace = published.data.games.find(game => game.gameId === 43868)?.players.find(player => player.playerName === 'Local Ace');
  expect(publishedSf6Ace).toBeDefined();
  await expect(standings.getByRole('region', { name: 'Street Fighter 6 standings table' }).getByRole('row').filter({ hasText: 'Local Ace' }).getByRole('cell').nth(1))
    .toHaveText(new RegExp('^' + publishedSf6Ace!.currentScore + '\\s*Previous: ' + (publishedSf6Ace!.previousScore ?? 'Unavailable') + '$'));
  await page.screenshot({ path: 'tmp/standings-review/local-api-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'tmp/standings-review/local-api-mobile.png', fullPage: true });
  expect(await detail.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const tokyo = await browser.newContext({ baseURL: 'https://localhost:4200', ignoreHTTPSErrors: true, timezoneId: 'Asia/Tokyo' });
  try {
    const east = await tokyo.newPage(); await east.goto('/leaderboards/900023');
    await expect(east.locator('app-league-details time[datetime="2026-11-27"]')).toHaveText('Nov 27, 2026');
    await expect(east.locator('time[datetime="2026-11-28T02:00:00.000Z"]')).toHaveText('Nov 28, 2026, 11:00:00 AM');
  } finally { await tokyo.close(); }

  // Only read responses are overridden below, after real DTO/database assertions above.
  let rankingRequests = 0;
  page.on('request', request => { if (new URL(request.url()).pathname === '/api/leagues/900023/standings') rankingRequests++; });
  await page.route('**/api/leagues/GetLeagueTournamentSchedule?**', route => route.fulfill({ status: 503, json: { response: 'Unavailable' } }));
  await schedule.getByRole('button', { name: 'Refresh schedule' }).click();
  await expect(schedule.getByRole('alert')).toHaveText('Schedule could not be loaded because the service is temporarily unavailable. Try again.');
  await expect(schedule.getByText('No tournaments with announced dates are available for this league yet.')).toHaveCount(0);
  await expect(ace.getByRole('cell').nth(1)).toContainText(String(publishedAce!.currentScore));
  await page.unroute('**/api/leagues/GetLeagueTournamentSchedule?**');
  await schedule.getByRole('button', { name: 'Retry schedule' }).click();
  await expect(firstBracket).toBeVisible(); expect(rankingRequests).toBe(0);

  let release!: () => void;
  const gate = new Promise<void>(resolve => release = resolve);
  await page.route('**/api/leagues/900023/standings', async route => { await gate; await route.fulfill({ json: { ...empty.data, leagueId: 900023 } }); });
  await standings.getByRole('button', { name: 'Refresh standings' }).click();
  await expect(standings.getByRole('status')).toHaveText('Loading standings…');
  await expect(standings.getByRole('button', { name: 'Refresh standings' })).toBeDisabled();
  await expect(firstBracket).toBeVisible(); release();
  await expect(standings).toContainText('No standings in this publication.');
  await page.unroute('**/api/leagues/900023/standings');
  await page.route('**/api/leagues/900023/standings', route => route.fulfill({ status: 429, json: {} }));
  await standings.getByRole('button', { name: 'Refresh standings' }).click();
  await expect(standings.getByRole('alert')).toContainText('Wait a moment');
  await page.unroute('**/api/leagues/900023/standings');
  await standings.getByRole('button', { name: 'Retry standings' }).click();
  await expect(ace.getByRole('cell').nth(1)).toContainText(String(publishedAce!.currentScore));

  await page.goto('/leaderboards/900024');
  await expect(detail.getByRole('heading', { name: 'Local Undated League' })).toBeVisible();
  await expect(detail.locator('header time')).toHaveText(['To be announced', 'To be announced']);
  await expect(schedule.getByRole('status')).toContainText('No tournaments with announced dates');
  await expect(standings).toContainText('No standings in this publication.');
  await expect(detail.getByRole('link', { name: 'Join this league' })).toHaveCount(0);
  await page.goto('/leaderboards/2147483647');
  await expect(detail.getByRole('heading', { name: 'League not found' })).toBeVisible();
  await page.goto('/leaderboards/not-an-id');
  await expect(detail.getByRole('alert')).toHaveText('This league ID is invalid.');

  await page.route('**/api/leagues/GetLeaguesByLeagueIds?**', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/leaderboards/900023');
  await expect(detail.getByRole('alert')).toHaveText('League details could not be loaded because the service is temporarily unavailable. Try again.');
  await page.unroute('**/api/leagues/GetLeaguesByLeagueIds?**');
  await detail.getByRole('button', { name: 'Retry league details' }).click();
  await expect(ace.getByRole('cell').nth(1)).toContainText(String(publishedAce!.currentScore));

  await page.route('**/api/leagues/GetAvailableLeagues', route => route.fulfill({ status: 500, json: {} }));
  await detail.getByRole('link', { name: '← League catalogue' }).click();
  await expect(catalogue.getByRole('alert')).toBeVisible();
  await page.unroute('**/api/leagues/GetAvailableLeagues');
  await page.route('**/api/leagues/GetAvailableLeagues', route => route.fulfill({ json: [] }));
  await catalogue.getByRole('button', { name: 'Retry leagues' }).click();
  await expect(catalogue.getByRole('status')).toHaveText('No leagues are available yet. Check back later.');
  await page.unroute('**/api/leagues/GetAvailableLeagues');
  await catalogue.getByRole('button', { name: 'Refresh leagues' }).click();
  await expect(leagueRow).toBeVisible();
});
