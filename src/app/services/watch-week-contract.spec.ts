import { ChannelWeek, readChannelWeek } from './watch-week-contract';
import { weekFixture } from './watch-week.fixture';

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

  it('requires gaps and coverage to account for reservations and ignore planned live', () => {
    rejects(w => w.days[0].coverage = 'full');
    rejects(w => w.days[0].gaps[0].startsAt = w.days[0].startsAt);
    rejects(w => w.days[2].coverage = 'full');
    rejects(w => w.days[3].gaps = []);
    rejects(w => w.days[4].programs.push(w.days[3].programs[0]));
  });
});
