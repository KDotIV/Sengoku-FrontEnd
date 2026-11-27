import { expect } from '@playwright/test';
import { api, test } from './test-support';

test.use({ timezoneId: 'America/Los_Angeles' });

test('league dates, multi-game results and independent section recovery work against the local API', async ({ page, browser }) => {
  await page.goto('/leaderboards');
  expect((await api(page, '/_local/messages')).status).toBe(200);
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
  await expect(schedule.getByText('To be announced', { exact: true })).toHaveCount(3);
  await expect(firstBracket.getByRole('cell').last()).toHaveText('0');
  const strive = standings.getByRole('region', { name: 'Guilty Gear Strive standings table' });
  const ace = strive.getByRole('row').filter({ hasText: 'Local Ace' });
  await expect(ace.getByRole('cell')).toHaveText(['1', '210', '3', '+12', 'Nov 27, 2026, 7:00:00 AM']);
  await expect(strive.getByRole('row').filter({ hasText: 'Local Rival' }).getByRole('cell').first()).toHaveText('1');
  await expect(standings.getByRole('region', { name: 'Street Fighter 6 standings table' }).getByRole('row').filter({ hasText: 'Local Ace' })).toContainText('700');
  await page.screenshot({ path: 'tmp/batch6/league-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'tmp/batch6/league-mobile.png', fullPage: true });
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
  page.on('request', request => { if (request.url().includes('/GetLeaderboardResultsByLeagueId')) rankingRequests++; });
  await page.route('**/api/leagues/GetLeagueTournamentSchedule?**', route => route.fulfill({ status: 503, json: { response: 'Unavailable' } }));
  await schedule.getByRole('button', { name: 'Refresh schedule' }).click();
  await expect(schedule.getByRole('alert')).toHaveText('Schedule could not be loaded. Try again.');
  await expect(schedule.getByText('No tournaments are scheduled for this league yet.')).toHaveCount(0);
  await expect(ace).toContainText('210');
  await page.unroute('**/api/leagues/GetLeagueTournamentSchedule?**');
  await schedule.getByRole('button', { name: 'Retry schedule' }).click();
  await expect(firstBracket).toBeVisible(); expect(rankingRequests).toBe(0);

  let release!: () => void;
  const gate = new Promise<void>(resolve => release = resolve);
  await page.route('**/api/leagues/GetLeaderboardResultsByLeagueId?**', async route => { await gate; await route.fulfill({ json: [] }); });
  await standings.getByRole('button', { name: 'Refresh standings' }).click();
  await expect(standings.getByRole('status')).toHaveText('Loading standings…');
  await expect(standings.getByRole('button', { name: 'Refresh standings' })).toBeDisabled();
  await expect(firstBracket).toBeVisible(); release();
  await expect(standings.getByRole('status')).toContainText('No standings have been recorded');
  await page.unroute('**/api/leagues/GetLeaderboardResultsByLeagueId?**');
  await page.route('**/api/leagues/GetLeaderboardResultsByLeagueId?**', route => route.fulfill({ status: 429, json: {} }));
  await standings.getByRole('button', { name: 'Refresh standings' }).click();
  await expect(standings.getByRole('alert')).toContainText('Wait a moment');
  await page.unroute('**/api/leagues/GetLeaderboardResultsByLeagueId?**');
  await standings.getByRole('button', { name: 'Retry standings' }).click();
  await expect(ace).toContainText('210');

  await page.goto('/leaderboards/900024');
  await expect(detail.getByRole('heading', { name: 'Local Undated League' })).toBeVisible();
  await expect(detail.locator('header time')).toHaveText(['To be announced', 'To be announced']);
  await expect(schedule.getByRole('status')).toContainText('No tournaments are scheduled');
  await expect(standings.getByRole('status')).toContainText('No standings have been recorded');
  await expect(detail.getByRole('link', { name: 'Join this league' })).toHaveCount(0);
  await page.goto('/leaderboards/2147483647');
  await expect(detail.getByRole('heading', { name: 'League not found' })).toBeVisible();
  await page.goto('/leaderboards/not-an-id');
  await expect(detail.getByRole('alert')).toHaveText('This league ID is invalid.');

  await page.route('**/api/leagues/GetLeaguesByLeagueIds?**', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/leaderboards/900023');
  await expect(detail.getByRole('alert')).toHaveText('League details could not be loaded. Try again.');
  await page.unroute('**/api/leagues/GetLeaguesByLeagueIds?**');
  await detail.getByRole('button', { name: 'Retry league details' }).click();
  await expect(ace).toContainText('210');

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
