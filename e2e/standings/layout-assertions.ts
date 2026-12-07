import { expect, Locator } from '@playwright/test';

/** Measure clipping by the fixed scroll pane, rather than DOM visibility alone. */
export async function expectInitialRows(body: Locator, requestedCount: number) {
  const measured = await body.evaluate((element, requested) => {
    const pane = element.getBoundingClientRect();
    const top = pane.top + element.clientTop, bottom = top + element.clientHeight;
    const rows = Array.from(element.querySelector('tbody')?.querySelectorAll('tr') ?? []);
    return { name: element.getAttribute('aria-label'), scrollTop: element.scrollTop,
      availableRows: rows.length, requiredRows: Math.min(requested, rows.length),
      fullyVisibleRows: rows.filter(row => {
        const box = row.getBoundingClientRect();
        return box.top >= top - 1 && box.bottom <= bottom + 1;
      }).length,
      firstRows: rows.slice(0, requested).map((row, index) => {
        const box = row.getBoundingClientRect();
        return { position: index + 1, top: box.top - top, bottom: box.bottom - top };
      }), paneHeight: element.clientHeight };
  }, requestedCount);
  expect(measured.scrollTop, `${measured.name} starts at its first rows`).toBe(0);
  for (const row of measured.firstRows) {
    expect(row.top, `${measured.name} row ${row.position} is not clipped above`).toBeGreaterThanOrEqual(-1);
    expect(row.bottom, `${measured.name} row ${row.position} fits inside its ${measured.paneHeight}px pane`).toBeLessThanOrEqual(measured.paneHeight + 1);
  }
  expect(measured.fullyVisibleRows).toBeGreaterThanOrEqual(measured.requiredRows);
  return measured;
}
