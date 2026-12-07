import { expect, test } from '@playwright/test';
import { BracketWatchResult } from '../../src/app/services/bracket-snapshot.models';

// Real Angular + local Provider integration. Never writes before confirming the
// harness-only endpoint; all identities and Start.gg data are synthetic fixtures.
test('local BracketRunner: visible player search, analyst capture and public sharing', async ({ page, request, baseURL }) => {
  expect(baseURL).toBe('https://localhost:4200');
  expect((await request.get('/_local/messages')).status(), 'Start the isolated LocalEnvironment harness').toBe(200);
  expect((await request.get('/health/ready')).status(), 'Provider and snapshot worker must be ready').toBe(200);

  await page.goto('/bracket-runner');
  const runner = page.locator('app-bracket-runner');
  const playerName = page.getByLabel('Player name (exact gamerTag)', { exact: true });
  await expect(playerName).toBeVisible();
  await runner.getByRole('link', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('admin@local.test');
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/bracket-runner');

  await page.getByLabel('Start.gg tournament or event URL').fill('https://start.gg/tournament/local-anime');
  await playerName.fill('Mirror');
  await page.getByRole('button', { name: 'Find player', exact: true }).click();
  const event = page.getByLabel('Game event', { exact: true });
  await expect(event.locator('option')).toHaveCount(3);
  await expect(event).toHaveValue('');
  await expect(playerName).toHaveValue('Mirror');
  await event.selectOption('tournament/local-anime/event/strive');
  await page.getByRole('button', { name: 'Find player', exact: true }).click();
  const player = page.getByLabel('Player in this event');
  await expect(player.locator('option')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Generate snapshot', exact: true })).toBeDisabled();
  await player.selectOption({ label: 'Mirror · Start.gg #900502 · Entrant #100' });

  const captureResponse = page.waitForResponse(response => response.url().endsWith('/BracketRunner/Snapshots') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Generate snapshot', exact: true }).click();
  const response = await captureResponse;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toEqual({ eventSlug: 'tournament/local-anime/event/strive', startggPlayerId: 900502, forceRefresh: false });
  const capture: BracketWatchResult = await response.json();
  expect(capture.snapshot, 'Local Provider must produce a successful capture').not.toBeNull();
  await expect(page).toHaveURL(`/bracket-runner/${capture.watchId}`);
  await expect(page.getByRole('region', { name: 'Pool snapshot', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Round 1 · Pool 1', exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Mirror player card' })).toHaveCount(2);
  await expect(page.getByText('Next opponent', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Public snapshot link')).toHaveValue(`${baseURL}/bracket-runner/${capture.watchId}`);
  const emptyCard = page.locator('app-bracket-player-card').filter({ has: page.getByText('No qualifying final placements in this period.', { exact: true }) }).first();
  await emptyCard.getByText('Player history', { exact: true }).click();
  const emptyPlacements = emptyCard.getByText('No qualifying final placements in this period.', { exact: true });
  await expect(emptyPlacements).toBeVisible();
  expect(await emptyPlacements.evaluate(element => {
    const text = document.createRange(); text.selectNodeContents(element);
    return text.getBoundingClientRect().width / element.getBoundingClientRect().width;
  }), 'Empty history text must use the card width instead of the rank column').toBeGreaterThan(0.6);
  await emptyCard.getByText('Player history', { exact: true }).click();
  await page.screenshot({ path: 'test-results/bracket-local-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/bracket-local-mobile.png', fullPage: true });

  // The request fixture has no browser-session cookies: this is a public GET.
  const shared = await request.get(`/api/players/BracketRunner/Snapshots/${capture.watchId}`);
  expect(shared.status()).toBe(200);
  expect((await shared.json()).watchId).toBe(capture.watchId);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('article', { name: 'Mirror player card' })).toHaveCount(2);
  await expect(runner.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
});
