import { channelListing } from './channel-listing';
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
});
