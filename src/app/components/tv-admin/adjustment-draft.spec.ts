import type { OperatorGame, OperatorWindow, ScheduleChange } from '../../services/tv-operations.models';
import { canAdjust, canTrim, draftChange, stillAdjustable } from './adjustment-draft';

describe('TV_FGC schedule drafts', () => {
  const now = Date.parse('2026-12-31T23:00:00Z');
  const slot: OperatorWindow = {
    airingId: '10000000-0000-4000-8000-000000000001', programId: '20000000-0000-4000-8000-000000000002',
    title: 'Winter bracket', startsAt: '2026-12-31T23:55:30.123456Z', endsAt: '2027-01-01T00:55:30.123456+00:00'
  };
  const game: OperatorGame = {
    gameId: 43868, guideVersion: 5, scheduleRevision: 17, state: 'standby', canMarkDelayed: false,
    windows: [slot], next: slot
  };
  const live: OperatorGame = { ...game, state: 'live', current: { ...slot }, next: null };
  const during = Date.parse('2027-01-01T00:00:00Z');

  function change(value: ScheduleChange | string): ScheduleChange {
    if (typeof value === 'string') throw new Error(value);
    return value;
  }

  it('keeps exact IDs, the schedule revision and UTC microseconds when shifting across a year boundary', () => {
    expect(canAdjust(game, slot, now)).toBeTrue();
    const moved = change(draftChange(game, slot, 10, 10, now));
    expect(moved).toEqual({
      gameId: 43868, airingId: slot.airingId, programId: slot.programId, expectedScheduleRevision: 17,
      originalStartsAt: '2026-12-31T23:55:30.123456Z', originalEndsAt: '2027-01-01T00:55:30.123456+00:00',
      startsAt: '2027-01-01T00:05:30.123456Z', endsAt: '2027-01-01T01:05:30.123456+00:00'
    });
    expect(canTrim(moved, now)).toBeFalse();
    expect(change(draftChange(game, slot, -10, -10, now)).startsAt).toBe('2026-12-31T23:45:30.123456Z');
  });

  it('permits direct edits only for strict narrowing of a still-future slot', () => {
    for (const [start, end] of [[5, 0], [0, -5], [5, -5]]) {
      const trim = change(draftChange(game, slot, start, end, now));
      expect(canTrim(trim, now)).toBeTrue();
      expect(canTrim(trim, during)).toBeFalse();
    }
    const wider = change(draftChange(game, slot, -5, 5, now));
    expect(canTrim(wider, now)).toBeFalse();
    expect(canTrim({ ...wider, startsAt: slot.startsAt, endsAt: slot.endsAt }, now)).toBeFalse();
    expect(canTrim({ ...wider, startsAt: slot.startsAt, endsAt: slot.startsAt }, now)).toBeFalse();
  });

  it('rejects invalid inputs, empty changes, nonpositive intervals and starts at or before the server clock', () => {
    for (const [start, end] of [[0, 0], [60, 0], [0, -65], [-56, 0], [1.5, 0], [NaN, 1], [0, Infinity]]) {
      expect(typeof draftChange(game, slot, start, end, now)).toBe('string');
    }
    expect(typeof draftChange(game, { ...slot, startsAt: '2026-12-31T23:55:00Z' }, -55, 0, now)).toBe('string');
    expect(canAdjust({ ...game, scheduleRevision: 0 }, slot, now)).toBeFalse();
    expect(canAdjust(game, { ...slot, startsAt: '2026-12-31T23:55:30' }, now)).toBeFalse();
    expect(canAdjust(game, slot, NaN)).toBeFalse();
  });

  it('checks the 24-hour ceiling to the microsecond', () => {
    expect(change(draftChange(game, slot, 0, 1380, now)).endsAt).toBe('2027-01-01T23:55:30.123456+00:00');
    const longer = { ...slot, endsAt: '2027-01-01T00:55:30.123457Z' };
    expect(typeof draftChange(game, longer, 0, 1380, now)).toBe('string');
  });

  it('invalidates a plan when its proposed start passes, when it goes live or on a new revision', () => {
    const earlier = change(draftChange(game, slot, -30, -30, now));
    expect(stillAdjustable(game, earlier, now)).toBeTrue();
    expect(stillAdjustable(game, earlier, now + 30 * 60_000)).toBeFalse();
    expect(stillAdjustable({ ...game, scheduleRevision: 18 }, earlier, now)).toBeFalse();
    const moved = change(draftChange(game, slot, 20, 20, now));
    expect(stillAdjustable(live, moved, during)).toBeFalse();
    expect(stillAdjustable(live, change(draftChange(live, slot, 0, 10, during)), during)).toBeTrue();
  });

  it('allows only an end extension of the exact confirmed current original', () => {
    expect(canAdjust(live, slot, during)).toBeTrue();
    const extension = change(draftChange(live, slot, 0, 15, during));
    expect(extension.startsAt).toBe(slot.startsAt);
    expect(extension.endsAt).toBe('2027-01-01T01:10:30.123456+00:00');
    expect(canTrim(extension, during)).toBeFalse();
    expect(typeof draftChange(live, slot, 1, 15, during)).toBe('string');
    expect(typeof draftChange(live, slot, 0, -5, during)).toBe('string');
    expect(canAdjust({ ...live, state: 'backup-live' }, slot, during)).toBeFalse();
    expect(canAdjust({ ...live, state: 'reserved' }, slot, during)).toBeFalse();
    expect(canAdjust(game, slot, during)).toBeFalse();
    expect(canAdjust(live, { ...slot, programId: slot.airingId }, during)).toBeFalse();
    expect(canAdjust(live, { ...slot, endsAt: '2027-01-01T00:55:30.123455Z' }, during)).toBeFalse();
    expect(canAdjust(live, slot, Date.parse('2027-01-01T01:00:00Z'))).toBeFalse();
  });
});
