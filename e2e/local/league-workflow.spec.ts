import { expect } from '@playwright/test';
import { api, test } from './test-support';

test('a new Start.gg profile creates a local player, verifies ownership and joins a league', async ({ page, context }) => {
  await page.goto('/leaderboards/900021/register');
  expect((await api(page, '/_local/messages')).status).toBe(200);
  expect((await api(page, '/api/leagues/AddPlayerToLeague', 'POST', { playerIds: [1], leagueId: 900021 })).status).toBe(401);
  expect((await api(page, '/api/leagues/GetCurrentRunnerBoard?userId=1')).status).toBe(401);
  const form = page.locator('app-league-register');
  await expect(form.getByRole('heading', { name: 'Join Local Starter League' })).toBeVisible();
  await form.getByLabel('Start.gg profile URL or user slug').fill('user/local-newcomer');
  await form.getByRole('button', { name: 'Preview profile', exact: true }).click();
  await expect(form.getByText('Local Newcomer', { exact: true })).toBeVisible();
  await expect(form.getByText(/does not have a local Sengoku player yet/)).toBeVisible();
  await form.getByRole('link', { name: 'Create an account', exact: true }).click();
  await expect(page).toHaveURL(/user-register\?returnTo=/);
  await page.getByLabel('Username', { exact: true }).fill('League newcomer');
  const email = `league-${Date.now()}@local.test`;
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByLabel('Confirm password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Create account and continue' }).click();
  await page.getByRole('button', { name: 'Continue to your destination' }).click();
  await expect(page).toHaveURL(/\/leaderboards\/900021\/register$/);
  const csrf = (await api<{ requestToken: string }>(page, '/api/user/Csrf')).data.requestToken;
  expect((await api(page, '/api/leagues/AddPlayerToLeague', 'POST', { playerIds: [1], leagueId: 900021 }, csrf)).status).toBe(403);
  expect((await api(page, '/api/leagues/RegisterUserToLeague', 'POST', {}, csrf)).status).toBe(410);
  expect((await api(page, '/api/leagues/GetCurrentRunnerBoard?userId=1')).status).toBe(403);
  expect((await api(page, '/api/leagues/AddLeagueToUser?leagueId=900021&userId=1', 'POST', {}, csrf)).status).toBe(403);
  expect((await api(page, '/api/leagues/900021/registration', 'POST', {}, csrf)).status).toBe(403);
  await expect(form.getByRole('button', { name: 'Join league with my verified player' })).toBeDisabled();

  // Only the external consent screen is intercepted. State, callback, token exchange
  // (local transport), player linking, cookies and membership all use the real backend.
  await context.route('https://start.gg/oauth/authorize**', async route => {
    const url = new URL(route.request().url());
    const callback = new URL('https://localhost:4200/api/user/Startgg/Callback');
    callback.searchParams.set('state', url.searchParams.get('state')!);
    callback.searchParams.set('code', 'local-only-code');
    await route.fulfill({ status: 302, headers: { location: callback.href }, body: '' });
  });
  await form.getByRole('button', { name: 'Link Start.gg account', exact: true }).click();
  await expect(form.getByRole('button', { name: 'Join league with my verified player' })).toBeEnabled({ timeout: 20_000 });
  const session = (await api<{ playerId: number }>(page, '/api/user/Session')).data;
  expect(session.playerId).toBeGreaterThan(0); expect(session.playerId).not.toBe(900502);
  const owned = '/api/leagues/900021/registration';
  // Lose the response after the server has committed; the UI must read before retrying.
  await page.route('**/api/leagues/900021/registration', async route => {
    if (route.request().method() !== 'POST') { await route.continue(); return; }
    const response = await route.fetch(); expect(response.status()).toBe(200);
    await route.abort('failed');
  });
  await form.getByRole('button', { name: 'Join league with my verified player' }).click();
  await expect(form.getByRole('button', { name: 'Check membership' })).toBeVisible();
  await form.getByRole('button', { name: 'Check membership' }).click();
  await expect(form.getByText('You are registered for Local Starter League.')).toBeVisible();
  await page.unroute('**/api/leagues/900021/registration');
  const status = (await api<{ playerId: number; registered: boolean }>(page, owned)).data;
  expect(status).toMatchObject({ playerId: session.playerId, registered: true });
  const duplicate = await api<{ alreadyRegistered: boolean }>(page, owned, 'POST', { playerId: 900502 }, csrf);
  expect(duplicate.status).toBe(200); expect(duplicate.data.alreadyRegistered).toBe(true);
  await page.reload(); await expect(form.getByText('You are registered for Local Starter League.')).toBeVisible();
  await page.screenshot({ path: 'tmp/batch4/league-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'tmp/batch4/league-mobile.png', fullPage: true });
  expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.goto('/leaderboards/900022/register');
  await expect(form.getByText('This league is not accepting registrations.')).toBeVisible();
  await expect(form.getByRole('button', { name: 'Join league with my verified player' })).toBeDisabled();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/leaderboards/900021/register');
  await form.getByRole('link', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/leaderboards\/900021\/register$/);
  await expect(form.getByText('You are registered for Local Starter League.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/user-login?returnTo=/leaderboards/900021/register');
  await page.getByLabel('Email', { exact: true }).fill('subscriber@local.test');
  await page.getByLabel('Password', { exact: true }).fill('LocalOnly-12345!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/leaderboards\/900021\/register$/);
  await expect(form.getByRole('button', { name: 'Join league with my verified player' })).toBeDisabled();
  const other = (await api<{ playerId: number; registered: boolean }>(page, '/api/leagues/900021/registration')).data;
  expect(other).toMatchObject({ playerId: 2, registered: false });
  await page.goto('/tournament-finder');
  for (const game of ['Tekken 7', 'Tekken Tag Tournament 2', 'MARVEL Tōkon: Fighting Souls', 'Avatar Legends: The Fighting Game']) {
    await expect(page.getByRole('checkbox', { name: game, exact: true })).toBeVisible();
  }
  await page.getByRole('checkbox', { name: 'Tekken 7', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Tekken Tag Tournament 2', exact: true }).check();
  expect((await api(page, '/assets/game-headers/17.jpg')).status).toBe(200);
  expect((await api(page, '/assets/game-headers/4985.png')).status).toBe(200);
  await page.screenshot({ path: 'tmp/batch5/catalogue-mobile.png', fullPage: true });
});

