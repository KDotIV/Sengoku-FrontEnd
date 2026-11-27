import { TestBed } from '@angular/core/testing';
import { CalendarDatePipe, dateOnly } from './date-only';

describe('League calendar dates', () => {
  it('preserves literal dates regardless of UTC or offset suffixes', () => {
    for (const value of ['2026-11-27', '2026-11-27T00:00:00', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00+14:00', '2026-11-27T23:00:00-12:00']) {
      expect(dateOnly(value)).toBe('2026-11-27');
      const pipe = TestBed.runInInjectionContext(() => new CalendarDatePipe());
      expect(pipe.transform(value)).toBe('Nov 27, 2026');
    }
  });
  it('does not invent dates for null, invalid or legacy sentinel values', () => {
    const pipe = TestBed.runInInjectionContext(() => new CalendarDatePipe());
    for (const value of [null, undefined, '', 'invalid', '2026-02-29', '2026-13-01', '0001-01-01T00:00:00']) {
      expect(dateOnly(value)).toBeNull(); expect(pipe.transform(value)).toBe('To be announced');
    }
    expect(dateOnly('2028-02-29')).toBe('2028-02-29');
  });
});
