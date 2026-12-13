import { ChannelWeek, readChannelWeek, validateLiveWindow } from './watch-week-contract';
import { weekFixture } from './watch-week.fixture';

describe('Guide live window contract', () => {
  const live = weekFixture.days[0].programs[2];
  const start = Date.parse(live.startsAt), end = Date.parse(live.endsAt);

  it('accepts an upcoming or current owner up to its exclusive end, across the repeated Eastern hour', () => {
    for (const now of [start - 1, start, end - 1]) expect(() => validateLiveWindow(live, now)).not.toThrow();
    for (const now of [end, end + 1, NaN]) expect(() => validateLiveWindow(live, now)).toThrowError(/invalid/);
  });

  it('requires a valid planned live identity, title and bounded UTC interval', () => {
    for (const edit of [
      { kind: 'replay' }, { kind: 'reserved' }, { airingId: '00000000-0000-0000-0000-000000000000' },
      { programId: 'invalid' }, { title: ' ' }, { title: 'Invalid\nname' }, { title: 'x'.repeat(201) },
      { startsAt: live.endsAt }, { startsAt: '2026-11-01T01:30:00-04:00' },
      { endsAt: '2026-11-02T05:30:01Z' }
    ]) expect(() => validateLiveWindow({ ...live, ...edit }, start)).toThrowError(/invalid/);
  });
});

describe('Weekly schedule contract', () => {
  function rejects(edit: (week: ChannelWeek) => void): void {
    const week = structuredClone(weekFixture);
    edit(week);
    expect(() => readChannelWeek(week, 18)).toThrowError(/weekly schedule/);
  }

  it('preserves Junes’ 25-hour Sunday, live overlay, midnight crossing and repeat airing', () => {
    const week = readChannelWeek(weekFixture, 18);
    expect(week).toEqual(weekFixture);
    const [sunday, monday, reserved, planned] = week.days;
    expect(Date.parse(sunday.endsAt) - Date.parse(sunday.startsAt)).toBe(25 * 3_600_000);
    expect(sunday.programs.at(-1)).toEqual(monday.programs[0]);
    expect(week.days[5].programs[0].programId).toBe(sunday.programs[0].programId);
    expect(reserved.gaps.length).toBe(0);
    expect(planned.coverage).toBe('empty');
    expect(planned.gaps.length).toBe(1);
  });

  it('accepts a 23-hour Eastern Sunday and refreshes at midnight', () => {
    const week = structuredClone(weekFixture);
    week.updatedAt = '2026-03-08T05:00:00Z';
    week.serverTime = '2026-03-09T03:59:00Z';
    week.nextRefreshAt = '2026-03-09T04:00:00Z';
    week.days.forEach((day, i) => {
      day.date = new Date(Date.UTC(2026, 2, 8 + i)).toISOString().slice(0, 10);
      day.startsAt = new Date(Date.UTC(2026, 2, 8 + i, i ? 4 : 5)).toISOString();
      day.endsAt = new Date(Date.UTC(2026, 2, 9 + i, 4)).toISOString();
      day.coverage = 'empty';
      day.programs = [];
      day.gaps = [{ startsAt: day.startsAt, endsAt: day.endsAt }];
    });
    expect(readChannelWeek(week, 18)).toEqual(week);
    week.nextRefreshAt = '2026-03-09T04:01:00Z';
    expect(() => readChannelWeek(week, 18)).toThrow();
  });

  it('rejects wrong identities, stale dates and invalid update or refresh clocks', () => {
    expect(() => readChannelWeek(null, 18)).toThrow();
    expect(() => readChannelWeek({ ...weekFixture, timeZone: 'UTC' }, 18)).toThrow();
    rejects(w => w.gameId++);
    rejects(w => w.scheduleRevision = 0);
    rejects(w => w.scheduleRevision = Number.MAX_SAFE_INTEGER + 1);
    rejects(w => w.serverTime = '2026-11-01T01:15:00-04:00');
    rejects(w => w.updatedAt = '2026-10-31T23:59:59Z');
    rejects(w => w.updatedAt = w.nextRefreshAt);
    rejects(w => w.nextRefreshAt = w.serverTime);
    rejects(w => w.nextRefreshAt = '2026-11-01T05:21:00Z');
    rejects(w => w.days.pop());
    rejects(w => w.days[1].date = w.days[0].date);
    rejects(w => w.days[0].status = 'draft');
    rejects(w => w.days[1].status = 'locked');
    rejects(w => w.days[0].endsAt = '2026-11-02T04:00:00Z');
  });

  it('rejects inconsistent crossings, malformed programs and overlaps within a lane', () => {
    rejects(w => w.days[1].programs[0].title = 'Changed title');
    rejects(w => w.days[1].programs[0].airingId = w.days[2].programs[0].airingId);
    rejects(w => w.days[0].programs[0].title = 'Control\ncharacter');
    rejects(w => w.days[0].programs[0].programId = 'not-a-guid');
    rejects(w => w.days[0].programs[0].endsAt = w.days[0].programs[0].startsAt);
    rejects(w => w.days[0].programs[1].startsAt = w.days[0].startsAt);
    rejects(w => w.days[0].programs.splice(3, 0, w.days[0].programs[2]));
    rejects(w => w.days[5].programs[0].airingId = w.days[0].programs[0].airingId);
    rejects(w => w.days[3].programs[0].endsAt = '2026-11-05T06:00:00Z');
  });

  function exclusiveWeek(): ChannelWeek {
    const week = structuredClone(weekFixture);
    const [sunday, , reserved, planned] = week.days;
    const [, replay, live] = sunday.programs;
    sunday.programs.splice(3, 0, {
      ...replay, airingId: '0000000e-0001-4000-8000-000000000001', startsAt: live.endsAt
    });
    replay.endsAt = live.startsAt;
    reserved.coverage = 'full';
    planned.coverage = 'partial';
    planned.gaps = [
      { startsAt: planned.startsAt, endsAt: planned.programs[0].startsAt },
      { startsAt: planned.programs[0].endsAt, endsAt: planned.endsAt }
    ];
    return week;
  }

  it('counts exclusive live windows and reservations as occupied without a fallback', () => {
    const week = exclusiveWeek();
    expect(readChannelWeek(week, 18)).toEqual(week);
    const day = week.days[2];
    day.programs[0].kind = 'plannedLive';
    expect(readChannelWeek(week, 18).days[2].coverage).toBe('full');
  });

  it('rejects mismatched gaps, mixed coverage rules and overlaps in an exclusive schedule', () => {
    const week = exclusiveWeek();
    const [sunday, , reserved, planned] = week.days;
    reserved.coverage = 'empty';
    expect(() => readChannelWeek(week, 18)).toThrowError(/invalid/);
    reserved.coverage = 'full';
    planned.gaps[0].endsAt = planned.programs[0].endsAt;
    expect(() => readChannelWeek(week, 18)).toThrowError(/invalid/);
    planned.gaps[0].endsAt = planned.programs[0].startsAt;
    sunday.programs[1].endsAt = sunday.programs[2].endsAt;
    expect(() => readChannelWeek(week, 18)).toThrowError(/invalid/);
  });

  it('requires legacy gaps and coverage to account for reservations and ignore live overlays', () => {
    rejects(w => w.days[0].coverage = 'full');
    rejects(w => w.days[0].gaps[0].startsAt = w.days[0].startsAt);
    rejects(w => w.days[2].coverage = 'full');
    rejects(w => w.days[3].gaps = []);
    rejects(w => w.days[4].programs.push(w.days[3].programs[0]));
  });
});
