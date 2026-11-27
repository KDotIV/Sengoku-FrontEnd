import { parseUtcDate } from './utc-date';

describe('UTC API timestamps', () => {
  it('honors UTC, explicit offsets, and offset-free database UTC without locale round trips', () => {
    for (const value of ['2026-11-27T18:00:00Z', '2026-11-27T13:00:00-05:00', '2026-11-27T18:00:00']) {
      expect(parseUtcDate(value)?.toISOString()).toBe('2026-11-27T18:00:00.000Z');
    }
    expect(parseUtcDate('2026-11-27T18:00:00.1234567')?.toISOString()).toBe('2026-11-27T18:00:00.123Z');
  });
  it('keeps missing and invalid bracket times blank', () => {
    for (const value of [null, undefined, '', 'not a date', '2026-11-27', '2026-11-27T99:00:00Z']) {
      expect(parseUtcDate(value)).toBeNull();
    }
  });
});
