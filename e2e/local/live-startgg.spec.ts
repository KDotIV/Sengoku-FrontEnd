import { expect, test } from '@playwright/test';
import { writeFile, unlink } from 'node:fs/promises';
import { api } from './test-support';
import { BracketWatchResult } from '../../src/app/services/bracket-snapshot.models';

// Explicit opt-in: actual Start.gg GraphQL, isolated local database and captured
// delivery transports. No endpoint interception or fabricated snapshot responses.
test('live Start.gg completed run: ordinary analyst, real history and anonymous sharing', async ({ page, context, browser, request, baseURL }) => {
  test.skip(process.env['SENGOKU_LIVE_STARTGG'] !== '1', 'Requires the explicit backend live Start.gg local mode.');
  test.setTimeout(240_000);
  expect(baseURL).toBe('https://localhost:4201');
  const mode = await request.get('/_local/environment');
  expect(mode.status()).toBe(200);
  expect(await mode.json()).toEqual({ startgg: 'live', database: 'isolated', deliveries: 'captured' });
  expect((await request.get('/health/ready')).status()).toBe(200);
  const eventSlug = 'tournament/can-opener-series-vol-226-tokon-st/event/marvel-tokon';
  const parent = 'https://www.start.gg/tournament/can-opener-series-vol-226-tokon-st';
  const event = 'https://www.start.gg/' + eventSlug;
  const endpoint = '/api/players/BracketRunner/Snapshots';
  const posts: boolean[] = [];
  page.on('request', sent => {
    if (new URL(sent.url()).pathname === endpoint && sent.method() === 'POST') posts.push(sent.postDataJSON().forceRefresh);
  });

  await page.goto('/bracket-runner');
  await page.locator('app-bracket-runner').getByRole('link', { name: 'create an account', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill('Live bracket analyst');
  await page.getByLabel('Email', { exact: true }).fill(`live-bracket-${Date.now()}@local.test`);
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByLabel('Confirm password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Create account and continue' }).click();
  await page.getByRole('button', { name: 'Continue to your destination' }).click();
  await expect(page).toHaveURL('/bracket-runner');
  const account = await api<{ userId: number; playerId: number; isAdmin: boolean }>(page, '/api/user/Session');
  expect(account.status).toBe(200); expect(account.data.isAdmin).toBe(false);
  const link = await api<{ link: unknown }>(page, '/api/user/Startgg/Link');
  expect(link.data.link).toBeNull();

  async function find(url: string, name: string, missing = false) {
    await page.getByLabel('Start.gg tournament or event URL').fill(url);
    await page.getByLabel('Player name (exact gamerTag)', { exact: true }).fill(name);
    const discovery = page.waitForResponse(response => response.url().endsWith('/BracketRunner/Lookup'));
    await page.getByRole('button', { name: 'Find player', exact: true }).click();
    expect((await discovery).status()).toBe(200);
    const choice = page.getByLabel('Game event', { exact: true });
    await expect(choice).toBeVisible();
    if (await choice.inputValue() !== eventSlug) {
      await choice.selectOption(eventSlug);
      await page.getByRole('button', { name: 'Find player', exact: true }).click();
    }
    if (missing) {
      await expect(page.getByText('No entrant matches this player in the selected event.')).toBeVisible();
      return;
    }
    const player = page.getByLabel('Player in this event');
    await expect(player).toContainText('Start.gg #2954919 · Entrant #25470127');
    const option = player.locator('option').filter({ hasText: 'Start.gg #2954919 · Entrant #25470127' });
    await player.selectOption((await option.getAttribute('value'))!);
  }
  await find(parent, 'ONi Lucky');
  await find(event, 'Lucky');
  await find(event, 'SengokuNoMatchingPlayerAcceptance', true);
  await find(event, 'ONi | Lucky');
  const generated = page.waitForResponse(response => new URL(response.url()).pathname === endpoint && response.request().method() === 'POST', { timeout: 105_000 });
  await page.getByRole('button', { name: 'Generate snapshot', exact: true }).click();
  const response = await generated;
  const captured: BracketWatchResult = await response.json();
  expect(response.status(), JSON.stringify({ status: response.status(), error: captured.lastError })).toBe(200);
  expect(captured.snapshot).not.toBeNull();
  const snapshot = captured.snapshot!;
  expect(snapshot.startggPlayerId).toBe(2954919); expect(snapshot.entrantId).toBe(25470127);
  expect(snapshot.state).toBe('Completed'); expect(snapshot.finalPlacement).toBe(1); expect(snapshot.entrantCount).toBe(26);
  expect(snapshot.byeCount).toBe(1);
  expect(snapshot.playedSetsStatus).toBe('Complete'); expect(snapshot.playedSets).toHaveLength(8);
  expect(snapshot.playedSets!.filter(set => set.result === 'Win')).toHaveLength(7);
  expect(snapshot.playedSets!.filter(set => set.result === 'Loss')).toHaveLength(1);
  expect(new Set(snapshot.playedSets!.map(set => set.phaseGroupId))).toEqual(new Set([3549768, 3549770]));
  expect(new Set(snapshot.playedSets!.map(set => set.opponentStartggPlayerId)).size).toBe(6);
  expect(snapshot.playedSets!.filter(set => set.opponentEntrantId === 25471306)).toHaveLength(3);
  expect(snapshot.playedSets!.filter(set => set.playerScore === null && set.opponentScore === null)).toHaveLength(4);
  expect(snapshot.playedSets!.at(-1)!.setId).toBe('110856284');
  expect(snapshot.path).toHaveLength(0); expect(captured.nextCheckAt).toBeNull();
  await expect(page.locator('.played-sets li')).toHaveCount(8);
  const carousel = page.getByRole('region', { name: 'Competitor Path' });
  await expect(carousel.getByRole('article')).toHaveCount(3);
  const visibleIds = new Set<string>();
  for (let index = 0; index <= 5; index++) {
    await expect(carousel.locator('.position')).toHaveText(`${index + 1}–${index + 3} of 8`);
    for (const id of await carousel.locator('.slide').evaluateAll(items => items.map(item => item.getAttribute('data-player-id')!))) visibleIds.add(id);
    if (index < 5) await carousel.getByRole('button', { name: 'Next competitor' }).click();
  }
  expect(visibleIds.size).toBe(6);
  await expect(page.getByText('Next opponent', { exact: true })).toHaveCount(0);
  await expect(page.locator('.final-standing')).toContainText('1 of 26');
  await expect(carousel.getByRole('link', { name: 'Grand Final Reset' })).toHaveAttribute('href', event + '/set/110856284');

  const csrf = (await api<{ requestToken: string }>(page, '/api/user/Csrf')).data.requestToken;
  const cooling = await api<BracketWatchResult>(page, endpoint, 'POST', { eventSlug, startggPlayerId: 2954919, forceRefresh: true }, csrf);
  expect(cooling.status).toBe(429); expect(cooling.data.watchId).toBe(captured.watchId);
  expect(cooling.data.snapshot?.snapshotId).toBe(snapshot.snapshotId);

  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy share link' }).click();
  const shareUrl = await page.evaluate(() => navigator.clipboard.readText());
  expect(shareUrl).toBe(`${baseURL}/bracket-runner/${captured.watchId}`);
  await page.screenshot({ path: 'test-results/live-history-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/live-history-mobile.png', fullPage: true });

  const publicContext = await browser.newContext({ ignoreHTTPSErrors: true });
  let anonymousStatus = 0;
  try {
    const publicPage = await publicContext.newPage();
    let publicPosts = 0, csrfReads = 0, snapshotReads = 0;
    publicPage.on('request', sent => {
      const path = new URL(sent.url()).pathname;
      if (path === '/api/user/Csrf') csrfReads++;
      if (path === endpoint && sent.method() === 'POST') publicPosts++;
      if (path === endpoint + '/' + captured.watchId) {
        snapshotReads++; expect(sent.method()).toBe('GET'); expect(sent.headers()['cookie']).toBeUndefined();
      }
    });
    const saved = publicPage.waitForResponse(reply => new URL(reply.url()).pathname === endpoint + '/' + captured.watchId);
    await publicPage.goto(shareUrl); const anonymous = await saved; anonymousStatus = anonymous.status();
    expect(anonymousStatus).toBe(200); expect((await anonymous.json()).snapshot.snapshotId).toBe(snapshot.snapshotId);
    await expect(publicPage.locator('.played-sets li')).toHaveCount(8);
    await publicPage.reload(); await expect(publicPage.locator('.played-sets li')).toHaveCount(8);
    const before = snapshotReads;
    await publicPage.clock.install(); await publicPage.clock.fastForward(65_000);
    expect(snapshotReads).toBe(before); expect(publicPosts).toBe(0); expect(csrfReads).toBe(0);
  } finally { await publicContext.close(); }

  const failureFile = process.env['SENGOKU_LIVE_FAILURE_FILE'];
  expect(failureFile, 'Supply the ignored live-harness fault file to verify last-good preservation').toBeTruthy();
  let retainedOnFailure = false;
  try {
    await expect(page.getByRole('button', { name: 'Refresh snapshot', exact: true })).toBeEnabled({ timeout: 70_000 });
    await writeFile(failureFile!, 'local acceptance test');
    const failed = page.waitForResponse(reply => new URL(reply.url()).pathname === endpoint && reply.request().method() === 'POST');
    await page.getByRole('button', { name: 'Refresh snapshot', exact: true }).click();
    const old: BracketWatchResult = await (await failed).json();
    expect(old.lastError).toBeTruthy(); expect(old.snapshot?.snapshotId).toBe(snapshot.snapshotId); expect(old.snapshot?.playedSets).toHaveLength(8);
    retainedOnFailure = true;
    await expect(page.locator('.played-sets li')).toHaveCount(8);
  } finally { await unlink(failureFile!).catch(() => undefined); }
  const count = posts.length;
  await page.goto('/'); await page.goto(shareUrl); await expect(page.locator('.played-sets li')).toHaveCount(8);
  expect(posts.length).toBe(count);
  const evidence = { environment: 'isolated local database; live read-only Start.gg GraphQL; captured delivery transports',
    eventId: snapshot.eventId, playerId: snapshot.startggPlayerId, entrantId: snapshot.entrantId,
    ordinaryUnlinkedAccount: !account.data.isAdmin && link.data.link === null, providerStatus: response.status(),
    watchId: captured.watchId, snapshotId: snapshot.snapshotId, capturedAt: snapshot.capturedAt,
    state: snapshot.state, byeCount: snapshot.byeCount, placement: snapshot.finalPlacement, entrants: snapshot.entrantCount,
    completedSets: snapshot.playedSets!.map(set => ({ id: set.setId, result: set.result, phaseGroupId: set.phaseGroupId, opponentEntrantId: set.opponentEntrantId })),
    anonymousGetStatus: anonymousStatus, cooldownStatus: cooling.status, retainedOnFailure, terminalPollingStopped: true, shareUrl };
  await writeFile('test-results/live-startgg-evidence.json', JSON.stringify(evidence, null, 2));
  console.log('LIVE ACCEPTANCE', JSON.stringify(evidence));
});
