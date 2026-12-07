import { expect, Page, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { LeagueStandingsDto } from '../../src/app/services/league.models';
import { gameName } from '../../src/app/shared/game-catalogue';
import { expectInitialRows } from '../standings/layout-assertions';

const provider = 'https://sengoku-alexandria-qa.azurewebsites.net';
const allowedApi = new Set(['/api/user/Session', '/api/leagues/GetAvailableLeagues',
  '/api/leagues/GetLeaguesByLeagueIds', '/api/leagues/GetLeagueTournamentSchedule',
  '/api/leagues/333404/standings', '/api/leagues/404590/standings']);
const panel = (page: Page) => page.getByRole('region', { name: 'Standings', exact: true });

async function expectPublished(page: Page, response: LeagueStandingsDto) {
  const standings = panel(page);
  expect(response.revision).not.toBeNull();
  await expect(standings).toContainText(`Publication revision ${response.revision}`);
  await expect(standings).toContainText(`Best ${response.policy.resultsPerPlayerPerGame}`);
  await expect(standings).toContainText(`Scoring policy: ${response.policy.version}`);
  if (response.calculatedAt) {
    await expect(standings.locator(`time[datetime="${new Date(response.calculatedAt).toISOString()}"]`)).toBeVisible();
  }
  if (response.isBaseline) await expect(standings).toContainText('Baseline publication. Previous scores and changes are unavailable.');
  if (!response.games.length) {
    await expect(standings).toContainText('No standings in this publication.');
    await expect(standings.getByRole('table')).toHaveCount(0);
  }
  for (const game of response.games) {
    const name = game.gameId === null ? 'Unassigned game' : gameName(game.gameId);
    const table = standings.getByRole('region', { name: `${name} standings table`, exact: true });
    await expect(table.getByRole('rowheader')).toHaveText(game.players.map(player => player.playerName));
    for (const [index, player] of game.players.entries()) {
      const cells = table.getByRole('row').nth(index + 1).getByRole('cell');
      await expect(cells.nth(0)).toContainText(player.rank === null ? 'Unranked' : String(player.rank));
      await expect(cells.nth(1)).toHaveText(new RegExp(`^${player.currentScore}\\s*Previous: ${player.previousScore ?? 'Unavailable'}$`));
      await expect(cells.nth(2)).toContainText(String(player.scoringResultCount));
      await expect(cells.nth(3)).toHaveText(player.scoreChange === null ? 'Unavailable' : `${player.scoreChange > 0 ? '+' : ''}${player.scoreChange}`);
    }
  }
}

test('new frontend reads populated and empty QA publications on desktop/mobile without scoring writes', async ({ page, request, context }) => {
  // This path comes from ProviderReadiness.cs and the prior QA read harness.
  const ready = await request.get(provider + '/health/ready');
  expect(ready.status()).toBe(200);
  const health: { status: string; revision: string } = await ready.json();
  expect(health.status).toBe('ready'); expect(health.revision).toMatch(/^[a-f\d]{40}$/i);
  const reads: Array<{ method: string; path: string; query: string }> = [];
  const blocked: string[] = [];
  page.on('request', sent => {
    const url = new URL(sent.url());
    if (url.pathname.startsWith('/api/')) reads.push({ method: sent.method(), path: url.pathname, query: url.search });
  });
  await page.route('**/*', route => {
    const sent = route.request(), url = new URL(sent.url()), path = url.pathname;
    if (url.hostname !== '127.0.0.1') { blocked.push('external ' + url.hostname); return route.abort(); }
    if (!path.startsWith('/api/')) return route.continue();
    if (sent.method() !== 'GET' || !allowedApi.has(path)) {
      blocked.push(`${sent.method()} ${path}`); return route.abort();
    }
    return route.continue();
  });
  const evidence: Array<Record<string, unknown>> = [];
  await mkdir('tmp/league-layout-review', { recursive: true });
  for (const leagueId of [333404, 404590]) {
    const path = `/api/leagues/${leagueId}/standings`;
    const direct = await request.get(provider + path);
    expect(direct.status()).toBe(200);
    const source: LeagueStandingsDto = await direct.json();
    expect(source.leagueId).toBe(leagueId);
    const initial = page.waitForResponse(reply => new URL(reply.url()).pathname === path);
    const scheduled = page.waitForResponse(reply => new URL(reply.url()).pathname === '/api/leagues/GetLeagueTournamentSchedule');
    await page.goto(`/leaderboards/${leagueId}`);
    const initialReply = await initial;
    expect(initialReply.status()).toBe(200);
    const shown: LeagueStandingsDto = await initialReply.json();
    expect(shown).toEqual(source);
    expect((await scheduled).status()).toBe(200);
    await expectPublished(page, shown);
    const schedule = page.getByRole('region', { name: 'Schedule', exact: true });
    const scheduleBody = page.getByRole('region', { name: 'Scheduled tournaments', exact: true });
    const standingsBody = page.getByRole('region', { name: 'Published standings', exact: true });
    await expect(schedule).not.toContainText('To be announced');
    expect(await schedule.locator('tbody tr').count()).toBe(await schedule.locator('tbody tr time[datetime]').count());
    const layouts: Array<Record<string, unknown>> = [];
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: width > 640 ? 900 : 844 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(overflow).toBe(false);
      await expect(scheduleBody).toHaveCSS('height', width > 640 ? '280px' : '480px');
      await expect(standingsBody).toHaveCSS('height', width > 640 ? '500px' : '640px');
      if (shown.games.some(game => game.players.length)) {
        const table = panel(page).locator('.table-wrapper').first();
        await table.focus(); await expect(table).toBeFocused();
      }
      await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
      await scheduleBody.evaluate(el => el.scrollTo(0, 0));
      await standingsBody.evaluate(el => el.scrollTo(0, 0));
      await page.evaluate(() => scrollTo(0, 0));
      const scheduleRect = (await schedule.boundingBox())!, standingsRect = (await panel(page).boundingBox())!;
      expect(standingsRect.y).toBeGreaterThanOrEqual(scheduleRect.y + scheduleRect.height);
      expect(Math.abs(scheduleRect.x - standingsRect.x)).toBeLessThan(1);
      expect(Math.abs(scheduleRect.width - standingsRect.width)).toBeLessThan(1);
      const initialSchedule = await expectInitialRows(scheduleBody, 3);
      const initialStandings = await expectInitialRows(standingsBody, 5);
      await page.screenshot({ path: `tmp/league-layout-review/qa-${leagueId}-${width}.png`, fullPage: true });
      if (width < 640) await page.locator('.league-data-grid').screenshot({ path: `tmp/league-layout-review/qa-${leagueId}-panels-${width}.png` });
      layouts.push({ width, documentOverflow: overflow, schedule: scheduleRect, standings: standingsRect, initialSchedule, initialStandings });
    }
    const reread = page.waitForResponse(reply => new URL(reply.url()).pathname === path);
    await panel(page).getByRole('button', { name: 'Refresh standings', exact: true }).click();
    const refreshedReply = await reread;
    expect(refreshedReply.status()).toBe(200);
    const refreshed: LeagueStandingsDto = await refreshedReply.json();
    expect(refreshed).toEqual(source);
    await expectPublished(page, refreshed);
    let injectedFailure = false;
    if (leagueId === 333404) {
      // Only this failure is synthetic. The retry returns the real unmodified QA GET.
      await page.route('**' + path, route => { injectedFailure = true; return route.fulfill({ status: 503, json: {} }); }, { times: 1 });
      await panel(page).getByRole('button', { name: 'Refresh standings', exact: true }).click();
      await expect(panel(page).getByRole('alert')).toContainText('temporarily unavailable');
      const retry = page.waitForResponse(reply => new URL(reply.url()).pathname === path && reply.status() === 200);
      await panel(page).getByRole('button', { name: 'Retry standings', exact: true }).click();
      const recovered: LeagueStandingsDto = await (await retry).json();
      expect(recovered).toEqual(source);
      await expectPublished(page, recovered);
    }
    evidence.push({ leagueId, revision: shown.revision, calculatedAt: shown.calculatedAt,
      freshness: shown.freshness, isBaseline: shown.isBaseline, policy: shown.policy,
      gameIds: shown.games.map(game => game.gameId), playerRows: shown.games.reduce((count, game) => count + game.players.length, 0),
      initialStatus: initialReply.status(), refreshStatus: refreshedReply.status(),
      refreshPreservedPublication: true, injected503ThenRealRetry: injectedFailure, layouts });
  }
  expect(blocked).toEqual([]);
  expect(reads.every(read => read.method === 'GET')).toBe(true);
  expect(reads.filter(read => read.path.endsWith('/standings')).every(read => read.query === '')).toBe(true);
  expect(reads.some(read => /GetLeaderboardResultsByLeagueId|UpdateLeaderboardStandingsLeague|Csrf/.test(read.path))).toBe(false);
  expect((await context.cookies()).filter(cookie => /sengoku/.test(cookie.name))).toEqual([]);
  const report = { provider, providerRevision: health.revision, frontendBaseCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    frontendScope: 'Current uncommitted frontend source served on loopback through the GET-only QA proxy; not a deployed frontend or production CORS check.',
    source: 'Existing real public QA league publications. Only one 503 GET failure is injected; all success data is from Provider.',
    leagues: evidence, apiRequests: reads, blockedRequests: blocked, apiMutations: 0, csrfRequests: 0 };
  await writeFile('tmp/league-layout-review/qa-published-standings-evidence.json', JSON.stringify(report, null, 2));
  console.log('QA published standings verified:', JSON.stringify({ providerRevision: health.revision, leagues: evidence, apiMutations: 0 }));
});
