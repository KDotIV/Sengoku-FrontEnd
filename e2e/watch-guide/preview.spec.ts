import { expect, test as base } from '@playwright/test';

const test = base.extend<{ fixtureBoundary: void }>({
  fixtureBoundary: [async ({ page }, use) => {
    const unexpected: string[] = [];
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      const local = url.origin === 'http://127.0.0.1:4282';
      if (local && url.pathname === '/api/user/Session' && request.method() === 'GET') {
        return route.fulfill({ status: 401, json: {} });
      }
      if (url.pathname.startsWith('/api/') || ['fetch', 'xhr'].includes(request.resourceType())) {
        unexpected.push(`${request.method()} ${url.origin}${url.pathname}`);
        return route.abort();
      }
      // Keep local artwork and application assets, block third-party images/fonts.
      return local ? route.continue() : route.abort();
    });
    await use();
    expect(unexpected, 'The preview must not request guide, account-write or external APIs').toEqual([]);
  }, { auto: true }]
});

test('keeps all eight game channels and their programs when highlighting podcasts', async ({ page }) => {
  await page.goto('/watch-guide/preview');
  const guide = page.locator('.watch-guide');
  await expect(page).toHaveTitle('TV_FGC — Design Preview | BattleLedger');
  await expect(guide.locator('.brand-stamp')).toHaveText('TVFGC');
  await expect(guide.getByRole('heading', { level: 1, name: 'TV_FGC Channel Guide', exact: true }))
    .toHaveText('CHANNEL GUIDE');
  const rows = guide.locator('app-watch-guide-channel');
  await expect(rows).toHaveCount(8);
  await expect(guide).toContainText('Fictional programs & times');
  const channelNames = await rows.locator('h3').allTextContents();
  expect(channelNames).toEqual(['TEKKEN', 'SF6', 'CITY OF THE WOLVES', 'SMASH ULTIMATE',
    'STRIVE', 'GRANBLUE RISING', 'UMVC3', 'MARVEL TŌKON']);
  const programIds = await rows.locator('button[data-program]').evaluateAll(
    buttons => buttons.map(button => (button as HTMLElement).dataset['program']));
  await guide.screenshot({ path: 'test-results/watch-guide/guide-desktop.png', animations: 'disabled' });

  const podcasts = guide.getByRole('button', { name: 'Podcasts', exact: true });
  await podcasts.click();
  await expect(podcasts).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(8);
  expect(await rows.locator('h3').allTextContents()).toEqual(channelNames);
  expect(await rows.locator('button[data-program]').evaluateAll(
    buttons => buttons.map(button => (button as HTMLElement).dataset['program']))).toEqual(programIds);
  for (const row of await rows.all()) await expect(row).toBeVisible();
  const podcast = rows.locator('[data-program="tekken-mishima-mic"]');
  const tournament = rows.locator('[data-program="tekken-iron-circuit"]');
  await expect(podcast).not.toHaveClass(/quiet/);
  await expect(tournament).toHaveClass(/quiet/);
  await expect(tournament).toBeVisible();
});

test('selects a stream, opens optional program details and browses neighboring programs with arrow keys', async ({ page }) => {
  await page.goto('/watch-guide/preview');
  const first = page.locator('[data-program="tekken-iron-circuit"]');
  const second = page.locator('[data-program="tekken-mishima-mic"]');
  const adjacent = page.locator('[data-program="sf6-neon-knockout"]');
  const dialog = page.getByRole('dialog');
  const info = page.getByRole('button', { name: 'Program info', exact: true });
  const selectedTitle = page.locator('.stream-view h2');
  await second.click();
  await expect(selectedTitle).toHaveText('The Mishima Mic');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog).not.toBeVisible();
  await info.click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('open', '');
  expect(await dialog.evaluate(element => element.matches(':modal'))).toBe(true);
  await expect(dialog.getByRole('heading', { name: 'The Mishima Mic' })).toBeVisible();
  await expect(dialog).toContainText('no connected broadcast or playback');
  await dialog.screenshot({ path: 'test-results/watch-guide/guide-dialog.png', animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(info).toBeFocused();

  await second.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(second).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(adjacent).toBeFocused();
  await page.keyboard.press('ArrowUp');
  // Vertical navigation follows the current program's start time (6:30 PM).
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(selectedTitle).toHaveText('Iron Circuit Finals');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog).not.toBeVisible();
  await info.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Back to TV_FGC' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(info).toBeFocused();
});

test('at 390px scrolls the schedule horizontally while game labels stay visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/watch-guide/preview');
  const guide = page.locator('.watch-guide');
  const scrollbox = guide.locator('.scrollbox');
  const labels = guide.locator('.channel-name');
  await expect(labels).toHaveCount(8);
  const bodyWidth = () => page.evaluate(() => ({
    body: document.body.scrollWidth, document: document.documentElement.scrollWidth, viewport: innerWidth
  }));
  let widths = await bodyWidth();
  expect(widths.body).toBeLessThanOrEqual(widths.viewport);
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  expect(await scrollbox.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  await guide.screenshot({ path: 'test-results/watch-guide/guide-mobile.png', animations: 'disabled' });

  const positions = await labels.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().left));
  const second = guide.locator('[data-program="tekken-mishima-mic"]');
  const before = await second.boundingBox();
  await scrollbox.evaluate(element => { element.scrollLeft = 350; });
  await expect.poll(() => scrollbox.evaluate(element => element.scrollLeft)).toBeGreaterThan(300);
  const afterPositions = await labels.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().left));
  afterPositions.forEach((left, index) => expect(Math.abs(left - positions[index])).toBeLessThanOrEqual(1));
  const after = await second.boundingBox();
  expect(before).not.toBeNull(); expect(after).not.toBeNull();
  expect(before!.x - after!.x).toBeGreaterThan(300);
  widths = await bodyWidth();
  expect(widths.body).toBeLessThanOrEqual(widths.viewport);
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  await guide.screenshot({ path: 'test-results/watch-guide/guide-mobile-scrolled.png', animations: 'disabled' });

  const size = page.getByRole('slider', { name: 'Stream size', exact: true });
  for (const key of ['Home', 'End']) {
    const target = Number(await size.getAttribute(key === 'Home' ? 'min' : 'max'));
    await size.press(key);
    // The native slider changes before Angular renders the new grid height.
    await expect(page.locator('.stream-pane')).toHaveCSS('height', target + 'px');
    const bounds = await page.locator('.watch-deck').boundingBox();
    const stream = await page.locator('.stream-pane').boundingBox();
    const schedule = await page.locator('.guide-pane').boundingBox();
    expect(bounds).not.toBeNull(); expect(stream).not.toBeNull(); expect(schedule).not.toBeNull();
    expect(stream!.height).toBeGreaterThan(100);
    expect(schedule!.height).toBeGreaterThan(100);
    expect(stream!.y).toBeGreaterThanOrEqual(bounds!.y - 1);
    expect(schedule!.y + schedule!.height).toBeLessThanOrEqual(bounds!.y + bounds!.height + 1);
    expect(await scrollbox.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
    widths = await bodyWidth();
    expect(widths.body).toBeLessThanOrEqual(widths.viewport);
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  }
});

test('resizes the stream with the native slider, separator keys and dragging without losing the lineup', async ({ page }) => {
  await page.goto('/watch-guide/preview');
  const selected = page.locator('[data-program="sf6-neon-knockout"]');
  await selected.click();
  const title = page.locator('.stream-view h2');
  await expect(title).toHaveText('Neon Knockout');
  const rows = page.locator('app-watch-guide-channel');
  const programIds = await rows.locator('button[data-program]').evaluateAll(
    buttons => buttons.map(button => (button as HTMLElement).dataset['program']));
  const range = page.getByRole('slider', { name: 'Stream size', exact: true });
  const divider = page.getByRole('separator', { name: 'Resize TV_FGC stream and lineup', exact: true });
  await expect(divider).toHaveAttribute('aria-orientation', 'horizontal');
  const min = Number(await range.getAttribute('min'));
  const max = Number(await range.getAttribute('max'));
  expect(max).toBeGreaterThan(min);
  await range.press('Home');
  await expect(range).toHaveValue(String(min));
  await range.press('ArrowRight');
  await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(min);
  await range.press('End');
  await expect(range).toHaveValue(String(max));
  await range.press('ArrowRight');
  await expect(range).toHaveValue(String(max));

  await divider.press('Home');
  await expect(range).toHaveValue(String(min));
  await divider.press('ArrowDown');
  await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(min);
  await divider.press('ArrowUp');
  await expect(range).toHaveValue(String(min));
  await divider.press('ArrowUp');
  await expect(range).toHaveValue(String(min));
  await divider.press('End');
  await expect(range).toHaveValue(String(max));
  expect(await page.locator('.scrollbox').evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
  await page.locator('.watch-deck').screenshot({ path: 'test-results/watch-guide/guide-stream-focus.png', animations: 'disabled' });

  await divider.press('Home');
  await divider.scrollIntoViewIfNeeded();
  const before = await page.locator('.stream-pane').boundingBox();
  const dividerBox = await divider.boundingBox();
  expect(before).not.toBeNull(); expect(dividerBox).not.toBeNull();
  const x = dividerBox!.x + dividerBox!.width / 2;
  const y = dividerBox!.y + dividerBox!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 70, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await page.locator('.stream-pane').boundingBox())!.height)
    .toBeGreaterThan(before!.height + 25);
  expect(Number(await range.inputValue())).toBeGreaterThan(min);
  expect(Number(await range.inputValue())).toBeLessThanOrEqual(max);
  await expect(rows).toHaveCount(8);
  expect(await rows.locator('button[data-program]').evaluateAll(
    buttons => buttons.map(button => (button as HTMLElement).dataset['program']))).toEqual(programIds);
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await expect(title).toHaveText('Neon Knockout');
});

test('uses native stream fullscreen and recovers when the browser rejects a later request', async ({ page }) => {
  await page.goto('/watch-guide/preview');
  const stream = page.locator('.stream-view');
  const fullscreen = page.getByRole('button', { name: 'Fullscreen', exact: true });
  await fullscreen.click();
  await expect.poll(() => stream.evaluate(element => document.fullscreenElement === element)).toBe(true);
  await expect(page.getByRole('button', { name: 'Exit fullscreen', exact: true })).toBeVisible();
  await expect(stream).toContainText('No broadcast is connected');
  await stream.screenshot({ path: 'test-results/watch-guide/guide-fullscreen.png', animations: 'disabled' });
  await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await expect(fullscreen).toBeEnabled();
  await expect(page.locator('app-watch-guide-channel')).toHaveCount(8);

  // A native exit outside the component must update the control and retain selection.
  await fullscreen.click();
  await expect.poll(() => stream.evaluate(element => document.fullscreenElement === element)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await expect(fullscreen).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Exit fullscreen', exact: true })).toHaveCount(0);
  await expect(stream.getByRole('heading', { name: 'Iron Circuit Finals' })).toBeVisible();
  await expect(page.locator('[data-program="tekken-iron-circuit"]')).toHaveAttribute('aria-pressed', 'true');

  // Only the error path is simulated. The successful transition above uses Chrome's native API.
  await stream.evaluate(element => {
    Object.defineProperty(element, 'requestFullscreen', { configurable: true,
      value: () => Promise.reject(new DOMException('Synthetic fullscreen denial', 'NotAllowedError')) });
  });
  await fullscreen.click();
  await expect(stream.getByRole('status')).toHaveText('Fullscreen could not start. Please try again.');
  await expect(fullscreen).toBeEnabled();
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect(stream.getByRole('heading', { name: 'Iron Circuit Finals' })).toBeVisible();
});
