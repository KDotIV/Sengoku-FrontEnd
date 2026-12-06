import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { BracketWatchResult } from '../../src/app/services/bracket-snapshot.models';

test('Lucky QA share: compact summary, every rematch on desktop/mobile, anonymous reload', async ({ page, context, request, baseURL }) => {
  const watchId = process.env['SENGOKU_QA_WATCH_ID'];
  test.skip(!watchId, 'Supply an existing public QA watch ID; this test creates no QA data.');
  expect(watchId).toMatch(/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i);
  const provider = 'https://sengoku-alexandria-qa.azurewebsites.net';
  const path = '/api/players/BracketRunner/Snapshots/' + watchId;
  const ready = await request.get(provider + '/health/ready');
  expect(ready.status()).toBe(200);
  const providerRevision = (await ready.json()).revision;
  const direct = await request.get(provider + path);
  expect(direct.status()).toBe(200);
  const watch: BracketWatchResult = await direct.json(), snapshot = watch.snapshot!;
  expect(snapshot.startggPlayerId).toBe(2954919);
  expect(snapshot.eventId).toBe(1766465); expect(snapshot.entrantId).toBe(25470127);
  expect(snapshot.state).toBe('Completed'); expect(snapshot.finalPlacement).toBe(1); expect(snapshot.entrantCount).toBe(26);
  expect(snapshot.byeCount).toBe(1); expect(snapshot.playedSetsStatus).toBe('Complete');
  const sets = snapshot.playedSets!;
  const expectedIds = ['110853333', '110853337', '110856280', '110856296', '110856297', '110856298', '110856283', '110856284'];
  expect(sets.map(set => set.setId)).toEqual(expectedIds);
  expect(sets.filter(set => set.result === 'Win')).toHaveLength(7);
  expect(sets.filter(set => set.result === 'Loss')).toHaveLength(1);
  expect(sets.filter(set => set.opponentEntrantId === 25471306)).toHaveLength(3);
  expect(new Set(sets.map(set => set.opponentStartggPlayerId)).size).toBe(6);
  expect(sets.filter(set => set.playerScore === null && set.opponentScore === null)).toHaveLength(4);

  const mutations: string[] = []; let csrfRequests = 0, snapshotReads = 0;
  page.on('request', sent => {
    const url = new URL(sent.url());
    if (url.pathname.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(sent.method())) mutations.push(sent.method() + ' ' + url.pathname);
    if (url.pathname === '/api/user/Csrf') csrfRequests++;
    if (url.pathname === path) snapshotReads++;
  });
  const session = page.waitForResponse(reply => new URL(reply.url()).pathname === '/api/user/Session');
  const saved = page.waitForResponse(reply => new URL(reply.url()).pathname === path);
  await page.goto('/bracket-runner/' + watchId);
  expect((await session).status()).toBe(401);
  const shared = await saved;
  expect(shared.status()).toBe(200); expect((await shared.json()).snapshot.snapshotId).toBe(snapshot.snapshotId);
  await expect(page.getByRole('button', { name: 'Refresh snapshot', exact: true })).toBeDisabled();
  await expect(page.locator('.focal-player .state')).toHaveText('Completed');
  await expect(page.locator('.focal-player .final-standing')).toContainText('1 of 26');
  await expect(page.locator('.run-record')).toContainText('7 wins · 1 loss · 8 completed sets');
  await expect(page.getByText(/Snapshot captured|Published bracket start|This run is complete/)).toHaveCount(0);
  await expect(page.getByText('Next opponent', { exact: true })).toHaveCount(0);

  const carousel = page.getByRole('region', { name: 'Competitor Path', exact: true });
  const layouts: Array<{ width: number; summaryHeight: number; visitedSetIds: string[] }> = [];
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width > 640 ? 1000 : 844 });
    await page.reload();
    const capacity = width > 640 ? 3 : 1;
    await expect(carousel).toHaveAttribute('data-direction', capacity === 3 ? 'horizontal' : 'vertical');
    await expect(carousel.locator('.slide')).toHaveCount(capacity);
    await expect(page.locator('.focal-player .summary-games')).toBeVisible();
    await expect(page.locator('.focal-player .placements')).not.toBeVisible();
    await page.locator('.focal-player summary').click();
    await expect(page.locator('.focal-player .placements')).toBeVisible();
    await expect(page.locator('.focal-player .placements li')).toHaveCount(5);
    await page.locator('.focal-player summary').click();
    const summary = (await page.locator('.focal-player article').boundingBox())!;
    if (capacity === 3) expect(summary.height).toBeLessThan(320);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const preview = page.locator('app-bracket-snapshot');
    const bounds = (await preview.boundingBox())!;
    await page.screenshot({ path: `test-results/lucky-summary-${width}.png`, fullPage: true,
      clip: { x: bounds.x, y: bounds.y + await page.evaluate(() => scrollY), width: bounds.width, height: Math.min(bounds.height, width > 640 ? 780 : 1220) } });
    const visited = new Set<string>();
    for (let index = 0; index <= sets.length - capacity; index++) {
      await expect(carousel.locator('.position')).toHaveText(capacity === 1 ? `${index + 1} of 8` : `${index + 1}–${index + 3} of 8`);
      const ids = await carousel.locator('.slide').evaluateAll(items => items.map(item => item.getAttribute('data-set-id')!));
      expect(ids).toEqual(expectedIds.slice(index, index + capacity)); ids.forEach(id => visited.add(id));
      if (index < sets.length - capacity) await carousel.getByRole('button', { name: 'Next competitor', exact: true }).click();
    }
    expect([...visited]).toEqual(expectedIds);
    await expect(carousel.getByRole('button', { name: 'Next competitor', exact: true })).toBeDisabled();
    await expect(carousel.getByRole('link', { name: 'Grand Final Reset', exact: true })).toHaveAttribute('href', /\/set\/110856284$/);
    layouts.push({ width, summaryHeight: summary.height, visitedSetIds: [...visited] });
  }
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy share link', exact: true }).click();
  await expect(page.getByText('Snapshot link copied.', { exact: true })).toBeVisible();
  const shareUrl = await page.evaluate(() => navigator.clipboard.readText());
  expect(shareUrl).toBe(`${baseURL}/bracket-runner/${watchId}`);
  const reloaded = page.waitForResponse(reply => new URL(reply.url()).pathname === path);
  await page.reload();
  const reload = await reloaded;
  expect(reload.status()).toBe(200); expect((await reload.json()).snapshot.snapshotId).toBe(snapshot.snapshotId);
  await expect(page.locator('.played-sets li')).toHaveCount(8);
  const reads = snapshotReads;
  await page.clock.install(); await page.clock.fastForward(65_000);
  expect(snapshotReads).toBe(reads); expect(mutations).toEqual([]); expect(csrfRequests).toBe(0);
  const evidence = { provider, providerRevision, watchId, snapshotId: snapshot.snapshotId, capturedAt: snapshot.capturedAt,
    eventId: snapshot.eventId, playerId: snapshot.startggPlayerId, placement: snapshot.finalPlacement,
    source: 'Existing QA snapshot generated by the user; no mocked API responses or generation in this read-only check',
    anonymousSessionStatus: 401, anonymousGetStatus: shared.status(), anonymousReloadStatus: reload.status(),
    completedSets: sets.map(set => ({ setId: set.setId, opponent: set.opponentName, result: set.result, round: set.roundLabel })),
    layouts, shareUrl, terminalPollingStopped: true, apiMutations: mutations.length, csrfRequests };
  await writeFile('test-results/qa-lucky-summary-evidence.json', JSON.stringify(evidence, null, 2));
  console.log('QA public watch verified:', JSON.stringify({ watchId, snapshotId: snapshot.snapshotId, layouts: layouts.map(layout => layout.width), anonymousGetStatus: shared.status(), apiMutations: mutations.length }));
});
