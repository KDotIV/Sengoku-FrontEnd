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
    expect(plan[3].fallbacks.map(f => [f.title, f.reserved])).toEqual([
      ['A', false], ['B', false], ['Break', true]
    ]);
    expect(plan[5].fallbacks).toEqual([]);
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

  it('shows the actual channel during a late start and early return without expanding the replay backward', () => {
    const week = weekFixture;
    const weekly = { week, plan: weekListings(week), status: 'ready' as const, observedAt: 0 };
    const slot = {
      startsAt: '2026-11-01T05:00:00Z', endsAt: '2026-11-01T07:00:00Z',
      video: { title: 'Metro Open top eight', provider: 'youtube' as const, gameId: 18, tournamentId: 1,
        videoId: 'abcdefghijk', broadcasterId: 'UCabcdefghijklmnopqrstuv', durationSeconds: 7200,
        verifiedAt: '2026-11-01T04:00:00Z', validUntil: '2026-11-01T08:00:00Z', available: true }
    };
    const at = (serverTime: string, onAir = false) => {
      const expiresAt = '2026-11-01T05:40:00Z';
      const guide: ChannelGuide = { ...standby, kind: onAir ? 'live' : 'replay', serverTime,
        slots: [slot], startsAt: slot.startsAt, endsAt: slot.endsAt, publishedAt: week.updatedAt,
        replay: onAir ? null : slot, nextTransitionAt: onAir ? expiresAt : slot.endsAt,
        offsetSeconds: onAir ? null : (Date.parse(serverTime) - Date.parse(slot.startsAt)) / 1000,
        live: onAir ? [{ provider: 'twitch', key: 'example', title: 'Opening commentary', sessionId: '111',
          evidence: 'curated', verifiedAt: serverTime, expiresAt, broadcasterId: null }] : [] };
      return channelListing({ channel, observedAt: 1, status: 'ready', guide }, 0, null, weekly);
    };
    const late = at('2026-11-01T05:30:00Z');
    expect(late.replayDuringLiveWindow).toBeTrue();
    expect(late.title).toBe(slot.video.title);
    const live = at('2026-11-01T05:35:00Z', true);
    expect(live.replayDuringLiveWindow).toBeFalse();
    expect(live.title).toBe('Opening commentary');
    expect(live.plan[0].planned).toBeTrue();
    expect(at('2026-11-01T05:36:00Z').replayDuringLiveWindow).toBeTrue();
    const after = at('2026-11-01T06:30:00Z');
    expect(after.replayDuringLiveWindow).toBeFalse();
    expect(after.plan[0].start).toBe(Date.parse('2026-11-01T06:30:00Z'));
    expect(after.plan[0].title).toBe('Metro Open top eight');
  });
});
