import { channelListing, weekListings } from './channel-listing';
import { weekFixture } from '../../services/watch-week.fixture';
import type { WeekProgram } from '../../services/watch-week-contract';
import { firstWindow, guideTime, timelineBlocks, timelineWindow } from './channel-timeline';
import type { ChannelGuide } from '../../services/watch-guide.models';

const hour = 3_600_000;
const sunday = Date.parse('2026-12-13T23:30:00Z');
const channel = { gameId: 18, name: 'Example' };
const standby: ChannelGuide = {
  gameId: 18, version: 2, kind: 'empty', publishedAt: null, startsAt: null, endsAt: null,
  serverTime: new Date(sunday).toISOString(), slots: [], reservations: [], live: [],
  replay: null, offsetSeconds: null, nextTransitionAt: null
};
const listing = (guide: ChannelGuide, observedAt = 100) =>
  channelListing({ channel, guide, observedAt, status: 'ready' }, 0, null);

describe('Channel timeline', () => {
  it('uses the newest available server sample and never substitutes device time', () => {
    const failed = channelListing({ channel, guide: null, status: 'unavailable' }, 0, null);
    expect(guideTime([failed], 3100)).toBeNull();
    const later = listing({ ...standby, serverTime: new Date(sunday + 4000).toISOString() }, 2100);
    expect(guideTime([later, listing(standby), failed], 3100)).toBe(sunday + 5000);
  });

  it('rolls the seven tabs at Eastern midnight across a year boundary', () => {
    const boundary = Date.parse('2027-01-01T05:00:00Z');
    const before = timelineWindow(boundary - 1, null);
    expect(before.days.map(day => day.number)).toEqual([31, 1, 2, 3, 4, 5, 6]);
    expect(before.day.until).toBe(boundary);
    const after = timelineWindow(boundary, before.start);
    expect(after.day.number).toBe(1);
    expect(after.start).toBe(boundary);
    expect(after.marker).toBe(0);
    expect(timelineWindow(boundary, Infinity).end).toBe(after.days[6].until);
  });

  it('shows the next guide reservation past Eastern midnight without making the draft an active owner', () => {
    const window = { ...weekFixture.days[0].programs[2], kind: 'plannedLive' as const,
      startsAt: '2026-12-14T05:30:00Z', endsAt: '2026-12-14T07:30:00Z' };
    const guide = { ...standby, serverTime: '2026-12-14T02:30:00Z', liveWindow: window,
      nextTransitionAt: window.startsAt };
    for (const windows of [[], [window]]) {
      const view = channelListing({ channel, guide, windows, status: 'ready' }, 0, null);
      expect(view.owner).toBeUndefined();
      expect(view.stream).toBeNull();
      expect(view.upcoming.length).toBe(1);
      expect(view.upcoming[0]).toEqual(jasmine.objectContaining({
        title: window.title, start: Date.parse(window.startsAt), end: Date.parse(window.endsAt), confirmed: false
      }));
    }
  });

  it('handles both Eastern DST changes and keeps five elapsed hours in either case', () => {
    for (const [at, hours] of [['2026-03-08T05:00:00Z', 23], ['2026-11-01T04:00:00Z', 25]] as const) {
      const range = timelineWindow(Date.parse(at), null);
      expect(range.day.at).toBe(Date.parse(at));
      expect(range.day.until - range.day.at).toBe(hours * hour);
      expect(range.end - range.start).toBe(5 * hour);
      expect(range.ticks.length).toBe(6);
      expect(new Set(range.ticks.map(t => t.label)).size).toBe(6);
    }
  });

  it('clips blocks to exclusive boundaries and drops same-version withdrawals', () => {
    const range = timelineWindow(sunday, sunday + 1.5 * hour);
    const block = (from: number, to: number) => ({
      startsAt: new Date(range.start + from * hour).toISOString(),
      endsAt: new Date(range.start + to * hour).toISOString()
    });
    const plan = listing({ ...standby, reservations: [block(-1, 0), block(0, 1), block(4, 6), block(6, 7)] });
    const visible = timelineBlocks(plan, range.start, range.end);
    expect(visible.map(b => [b.left, b.width])).toEqual([[0, 20], [80, 20]]);
    expect(visible.every(b => b.slot.reserved && !b.playing)).toBeTrue();
    expect(timelineBlocks(listing(standby), range.start, range.end)).toEqual([]);
    expect(range.marker).toBeNull();
    expect(firstWindow([plan], range.days[1])).toBe(range.days[1].at);
  });

  it('gives every planned broadcast its interval across adjacent replays, reservations and gaps', () => {
    const week = structuredClone(weekFixture);
    const day = week.days[0];
    const stamp = (minutes: number) => new Date(Date.parse(day.startsAt) + minutes * 60_000).toISOString();
    const program = (kind: WeekProgram['kind'], from: number, to: number, name: string) => ({
      kind, title: name, startsAt: stamp(from), endsAt: stamp(to), airingId: name, programId: name
    });
    day.programs = [
      program('replay', 0, 120, 'A'), program('plannedLive', 15, 30, 'First'),
      program('plannedLive', 45, 180, 'Second'), program('replay', 120, 150, 'B'),
      program('reserved', 150, 195, 'Break'), program('plannedLive', 195, 210, 'Third'),
      program('plannedLive', 210, 225, 'Fourth'), program('replay', 225, 245, 'C')
    ];
    const plan = weekListings(week).filter(slot => slot.start < Date.parse(stamp(300)));
    const minute = (t: number) => (t - Date.parse(day.startsAt)) / 60_000;
    expect(plan.map(s => [s.title, minute(s.start), minute(s.end)])).toEqual([
      ['A', 0, 15], ['First', 15, 30], ['A', 30, 45], ['Second', 45, 180],
      ['Break', 180, 195], ['Third', 195, 210], ['Fourth', 210, 225], ['C', 225, 245]
    ]);
    expect(plan.some(slot => 'fallbacks' in slot)).toBeFalse();
    expect(plan.some(slot => slot.title === 'B')).toBeFalse();
    expect(day.programs[0].endsAt).toBe(stamp(120));
  });

  it('deduplicates both sides of a split across Eastern midnight', () => {
    const week = structuredClone(weekFixture);
    const overnight = week.days[0].programs.at(-1)!;
    const expected = { ...week.days[0].programs[2], airingId: 'overnight',
      startsAt: '2026-11-02T04:00:00Z', endsAt: '2026-11-02T05:30:00Z' };
    week.days[0].programs.push(expected);
    week.days[1].programs.push(expected);
    const plan = weekListings(week);
    expect(plan.filter(s => s.key === expected.airingId).length).toBe(1);
    expect(plan.filter(s => s.title === overnight.title).map(s => [s.start, s.end])).toEqual([
      [Date.parse(overnight.startsAt), Date.parse(expected.startsAt)],
      [Date.parse(expected.endsAt), Date.parse(overnight.endsAt)]
    ]);
  });

  it('replaces a stale forecast with the guide owner and keeps its identity during standby', () => {
    const week = structuredClone(weekFixture);
    const [original] = week.days[0].programs.splice(2, 1);
    const owner = { ...original, kind: 'plannedLive' as const, title: 'Monthly tournament' };
    const weekly = { week, plan: weekListings(week), status: 'ready' as const, observedAt: 0 };
    const reserved = { ...standby, kind: 'reserved' as const, serverTime: owner.startsAt, liveWindow: owner,
      startsAt: owner.startsAt, endsAt: owner.endsAt, reservations: [owner], nextTransitionAt: owner.endsAt };
    const stream = { provider: 'twitch' as const, key: 'example', title: 'Commentary', sessionId: '111',
      evidence: 'curated', verifiedAt: owner.startsAt, expiresAt: owner.endsAt, broadcasterId: null };
    const onAir = { ...reserved, kind: 'live' as const, live: [stream] };
    for (const guide of [reserved, onAir, null]) {
      const item = channelListing({ channel, guide, owner, windows: [owner], observedAt: 1, status: 'ready',
        clock: Date.parse(owner.startsAt) }, 0, null, weekly);
      expect(item.title).toBe(owner.title);
      const slots = item.plan.filter(s => s.start < Date.parse(owner.endsAt));
      expect(slots.map(s => s.title)).toEqual([owner.title]);
      expect(slots[0].confirmed).toBe(guide === onAir);
      expect(item.standby?.nextReplay).toBeUndefined();
      expect(item.plan[1].start).toBe(Date.parse(owner.endsAt));
      expect(item.plan[1].title).toBe('Metro Open top eight');
    }
    expect(weekly.plan[1].confirmed).toBeFalse();
  });
});

describe('Missed-start channel listings', () => {
  const week = structuredClone(weekFixture);
  const owner = { ...week.days[0].programs[2], kind: 'plannedLive' as const };
  const { startsAt, endsAt, airingId } = owner;
  const since = '2026-11-01T05:35:00Z';
  const held: ChannelGuide = { ...standby, kind: 'reserved', liveWindow: owner, startsAt, endsAt,
    reservations: [{ startsAt, endsAt }], nextTransitionAt: endsAt, serverTime: '2026-11-01T05:40:00Z' };
  const weekly = { week, plan: weekListings(week), status: 'ready' as const, observedAt: 0 };
  const withWeek = (guide: ChannelGuide) => channelListing({
    channel, guide, owner, windows: [owner], observedAt: 100, status: 'ready'
  }, 0, null, weekly);

  it('shows the clipped recording in the viewer while preserving the whole original slot in the week', () => {
    const fragment = {
      sourceStartsAt: '2026-11-01T05:00:00Z', startsAt: since, endsAt: '2026-11-01T05:55:00Z',
      video: { provider: 'youtube' as const, gameId: 18, tournamentId: 123, videoId: 'abcdefghijk',
        broadcasterId: 'UCabcdefghijklmnopqrstuv', title: 'Earlier finals', durationSeconds: 3300, available: true,
        verifiedAt: '2026-11-01T04:30:00Z', validUntil: '2026-11-01T07:00:00Z' }
    };
    const guide: ChannelGuide = { ...held, kind: 'replay', publishedAt: '2026-11-01T04:45:00Z',
      startsAt: fragment.startsAt, endsAt: fragment.endsAt, slots: [fragment], replay: fragment,
      reservations: [], offsetSeconds: 2400, nextTransitionAt: fragment.endsAt,
      missedStart: { airingId, since, revision: 1, selection: 'backup-replay' } };
    const normal = listing({ ...guide, liveWindow: null, missedStart: undefined });
    for (const item of [listing(guide), withWeek(guide)]) {
      expect(item.title).toBe(fragment.video.title);
      expect(item.label).toBe('Backup replay · YouTube');
      expect(item.standby).toBeNull();
      expect(item.when).toBe(normal.when);
      expect(item.airtime).toBe(normal.airtime);
      expect(item.backupFor?.title).toBe(owner.title);
      expect(item.plan[0]).toEqual(jasmine.objectContaining({
        key: airingId, title: owner.title, start: Date.parse(startsAt), end: Date.parse(endsAt),
        label: 'Reserved · Backup replay', planned: true, reserved: true, confirmed: false
      }));
      expect(item.plan.some(slot => slot.title === fragment.video.title)).toBeFalse();
    }
  });

  it('shows backup title changes without confirming the scheduled event until it reclaims', () => {
    const stream = { provider: 'twitch' as const, key: 'alt_feed', title: 'Regional top eight',
      sessionId: '111', broadcasterId: '222', evidence: 'curated',
      verifiedAt: held.serverTime, expiresAt: '2026-11-01T05:42:00Z' };
    for (const title of [stream.title, 'Regional commentary', null]) {
      const item = withWeek({ ...held, kind: 'live', live: [{ ...stream, title }], nextTransitionAt: stream.expiresAt,
        missedStart: { airingId, since, revision: 2, selection: 'backup-live' } });
      expect(item.label).toBe('Backup live · Twitch');
      expect(item.title).toBe(title ?? stream.key);
      expect(item.when).toBe('');
      expect(item.standby).toBeNull();
      expect(item.plan[0]).toEqual(jasmine.objectContaining({
        title: owner.title, label: 'Reserved · Backup live', reserved: true, confirmed: false
      }));
    }
    const original = withWeek({ ...held, kind: 'live', nextTransitionAt: stream.expiresAt,
      live: [{ ...stream, key: 'main_feed', sessionId: '333', broadcasterId: '444', title: 'Commentary' }],
      missedStart: { airingId, since, revision: 3, selection: 'original' } });
    expect(original.title).toBe(owner.title);
    expect(original.label).toBe('Live · Twitch');
    expect(original.backupFor).toBeNull();
    expect(original.plan[0].confirmed).toBeTrue();
    expect(weekly.plan.find(slot => slot.key === airingId)?.label).toBe('Expected live');
  });

  it('keeps the reservation on standby at every revision without advertising a replay', () => {
    for (const revision of [1, 2, 3] as const) {
      const item = withWeek({ ...held, missedStart: { airingId, since, revision, selection: 'standby' } });
      expect(item.title).toBe(owner.title);
      expect(item.backupFor).toBeNull();
      expect(item.standby?.label).toBe('BROADCAST STANDBY');
      expect(item.standby?.nextReplay).toBeUndefined();
      expect(item.plan[0].label).toBe('Reserved · Standby');
    }
  });
});
