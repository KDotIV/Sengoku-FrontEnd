import { GuideCorrection, LiveWindow } from '../../services/watch-guide.models';
import { GuideCorrections } from './guide-corrections';
import { channelListing, weekListings } from './channel-listing';
import { weekFixture } from '../../services/watch-week.fixture';

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 20, 5, minutes)).toISOString();
const first: LiveWindow = {
  kind: 'plannedLive', title: 'Friday finals', startsAt: at(-20), endsAt: at(0),
  airingId: '01302049-86c8-4c55-b2ca-bf451ebeb775', programId: '9ab63a22-b438-4e10-b3e9-60155ec77c34'
};
const second = { ...first, title: 'Second finals', startsAt: at(0), endsAt: at(20),
  airingId: '8eb43a79-f715-4521-b9f1-0a77b41468a9', programId: '21d0f8e3-27d7-4fe4-89b5-cc09b90aa0d4' };

function shift(slot: LiveWindow, start: number, end: number, version: number): GuideCorrection {
  return { gameId: 18, airingId: slot.airingId, programId: slot.programId, originalStartsAt: slot.startsAt,
    originalEndsAt: slot.endsAt, startsAt: at(start), endsAt: at(end), version };
}

const moved = shift(first, 0, 20, 4);
const swap = shift(second, -20, 0, 4);
const snapshot = (corrections: GuideCorrection[], minutes = -25) => ({ serverTime: at(minutes), corrections });
const known = [first, second].map(owner => ({ owner, claimed: false, backup: false }));

describe('Per-game public guide corrections', () => {
  it('applies a complete transaction before checking collisions, independent of row order', () => {
    const result = new GuideCorrections(18, snapshot([swap, moved, { ...swap }]), undefined, known);
    expect(result.changes).toEqual([moved, swap]);
    expect(result.project(first)).toEqual({ ...first, startsAt: at(0), endsAt: at(20) });
    expect(result.project(second)).toEqual({ ...second, startsAt: at(-20), endsAt: at(0) });
    expect(result.agrees(first)).toBeFalse();
    expect(() => new GuideCorrections(18, snapshot([moved]), undefined, known)).toThrow();
    expect(() => new GuideCorrections(18, snapshot([moved, { ...swap, version: 5 }]), undefined, known)).toThrow();
  });

  it('rejects ambiguous duplicates, different programs, broken links and different microseconds', () => {
    const initial = new GuideCorrections(18, snapshot([moved]));
    const later = shift(initial.project(first)!, 25, 45, 9);
    const next = (corrections: GuideCorrection[], minutes = -24) =>
      new GuideCorrections(18, snapshot(corrections, minutes), initial);
    for (const wrong of [ { ...later, programId: second.programId },
        { ...later, originalStartsAt: later.originalStartsAt.replace('.000Z', '.0000001Z') },
        { ...later, originalEndsAt: at(21) }, { ...later, version: 4 } ]) {
      expect(() => next([moved, wrong])).toThrow();
    }
    expect(() => next([later])).toThrow();
    expect(() => next([moved, later], -26)).toThrow();
    expect(() => next([moved, later], -25)).toThrow();
    expect(() => next([{ ...moved, endsAt: at(21) }])).toThrow();
    expect(next([later, moved]).project(first)?.startsAt).toBe(at(25));
    expect(next([later, moved]).project({ ...first, programId: second.programId })).toBeNull();
    expect(() => new GuideCorrections(18, snapshot([{ ...moved, originalEndsAt: at(-1) }]),
      undefined, [known[0]])).toThrow();
  });

  it('keeps all links through the greatest intermediate end and expires airings independently', () => {
    const early = shift(second, 50, 60, 4);
    const extended = shift({ ...first, startsAt: moved.startsAt, endsAt: moved.endsAt }, 0, 40, 8);
    const short = { ...extended, version: 10, originalEndsAt: at(40), endsAt: at(10) };
    const edited = new GuideCorrections(18, snapshot([moved, early, extended, short]));
    expect(edited.project(first)?.endsAt).toBe(at(10));
    expect(() => new GuideCorrections(18, snapshot([early], 39), edited)).toThrow();
    const remaining = new GuideCorrections(18, snapshot([early], 40), edited);
    expect(remaining.changes).toEqual([early]);
    expect(new GuideCorrections(18, snapshot([], 60), remaining).changes).toEqual([]);
  });

  it('retains an active original through an extension, rejects a move, shortening or backup extension', () => {
    const before = new GuideCorrections(18, snapshot([], -12));
    const extend = shift(first, -20, 5, 2);
    const apply = (c: GuideCorrection, backup = false) =>
      new GuideCorrections(18, snapshot([c], -10), before, [{ owner: first, claimed: !backup, backup }]);
    expect(apply(extend).project(first)?.endsAt).toBe(at(5));
    expect(() => apply(extend, true)).toThrow();
    expect(() => apply(moved)).toThrow();
    expect(() => apply(shift(first, -20, -5, 2))).toThrow();
  });

  it('updates a stale weekly draft beyond the guide horizon without making it playable', () => {
    const week = structuredClone(weekFixture);
    const start = Date.parse(week.days[2].startsAt);
    const stamp = (h: number) => new Date(start + h * 3600_000).toISOString();
    const draft = { ...first, startsAt: stamp(1), endsAt: stamp(2) };
    week.days[2].programs = [draft];
    const change = { ...moved, originalStartsAt: draft.startsAt, originalEndsAt: draft.endsAt,
      startsAt: stamp(4), endsAt: stamp(5) };
    const corrections = new GuideCorrections(18, { corrections: [change], serverTime: week.serverTime });
    const weekly = { week, status: 'ready' as const, plan: weekListings(week) };
    const view = channelListing({ channel: { gameId: 18, name: 'Game' }, corrections, status: 'loading',
      guide: null }, 0, null, weekly);
    const slots = view.plan.filter(s => s.key === first.airingId);
    expect(slots.length).toBe(1);
    expect(slots[0].start).toBe(Date.parse(stamp(4)));
    expect(slots[0].confirmed).toBeFalse();
    expect(view.stream).toBeNull();
    expect(weekly.plan.find(s => s.key === first.airingId)?.start).toBe(Date.parse(stamp(1)));
  });
});
