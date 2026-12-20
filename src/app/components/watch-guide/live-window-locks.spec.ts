import type { ChannelGuide, LiveStream, LiveWindow } from '../../services/watch-guide.models';
import { LiveWindowLocks } from './live-window-locks';

describe('Eastern live window locks', () => {
  const interval = { startsAt: '2026-12-14T04:30:00Z', endsAt: '2026-12-14T05:30:00Z' };
  const now = Date.parse('2026-12-14T04:45:00Z');
  const owner: LiveWindow = {
    ...interval, title: 'Winter League', kind: 'plannedLive',
    airingId: '00000001-0001-4000-8000-000000000001', programId: '00000001-0002-4000-8000-000000000002'
  };
  const next: LiveWindow = {
    ...owner, airingId: '00000002-0001-4000-8000-000000000001', programId: '00000002-0002-4000-8000-000000000002',
    startsAt: interval.endsAt, endsAt: '2026-12-14T06:30:00Z', title: 'Next match'
  };
  const reserved: ChannelGuide = {
    ...interval, gameId: 18, version: 0, publishedAt: null, liveWindow: owner, kind: 'reserved',
    serverTime: new Date(now).toISOString(), slots: [], reservations: [interval], live: [],
    replay: null, offsetSeconds: null, nextTransitionAt: interval.endsAt
  };
  const twitch: LiveStream = {
    provider: 'twitch', key: 'synthetic', sessionId: 'session-1', title: null, broadcasterId: null,
    evidence: 'curated', verifiedAt: reserved.serverTime, expiresAt: '2026-12-14T04:46:00Z'
  };
  const youtube: LiveStream = { ...twitch, provider: 'youtube', key: 'synthetic_2', sessionId: 'synthetic_2' };
  const live = (stream = twitch): ChannelGuide => ({
    ...reserved, kind: 'live', live: [stream], nextTransitionAt: stream.expiresAt
  });
  const alternate = { ...twitch, broadcasterId: '1234', key: 'alternate' };
  const original = { ...twitch, broadcasterId: '5678' };
  const since = '2026-12-14T04:35:00Z';
  const decision = (revision: 1 | 2 | 3, seconds: number, feed?: LiveStream): ChannelGuide => ({
    ...(feed ? live(feed) : reserved),
    serverTime: new Date(now + seconds * 1000).toISOString(),
    missedStart: { airingId: owner.airingId, revision, since,
      selection: !feed ? 'standby' : revision === 2 ? 'backup-live' : 'original' }
  });
  let storage: Map<string, string>;
  let locks: LiveWindowLocks;

  beforeEach(() => {
    storage = new Map();
    spyOn(Storage.prototype, 'getItem').and.callFake(key => storage.get(key) ?? null);
    spyOn(Storage.prototype, 'setItem').and.callFake((key, value) => { storage.set(key, value); });
    spyOn(Storage.prototype, 'removeItem').and.callFake(key => { storage.delete(key); });
    locks = new LiveWindowLocks(18);
  });

  it('ignores drafts and ended windows, then retains a crossing through Eastern midnight until its exclusive end', () => {
    const ended = { ...next, startsAt: '2026-12-14T03:00:00Z', endsAt: interval.startsAt };
    expect(locks.remember(now, [next, ended])).toBeFalse();
    expect(locks.remember(now, [owner, next])).toBeTrue();
    expect(locks.windows).toEqual([owner]);
    expect(locks.remember(now, [])).toBeFalse();
    expect(locks.remember(Date.parse('2026-12-14T05:00:00Z'), [next])).toBeTrue();
    expect(locks.windows).toEqual([owner, next]);
    expect(locks.remember(Date.parse(interval.endsAt), [owner])).toBeTrue();
    expect(locks.windows).toEqual([next]);
    expect(locks.remember(Date.parse(next.endsAt), [])).toBeTrue();
    expect(storage.size).toBe(0);
  });

  it('keeps the first public identity and refuses retitles, shifts, overlaps and conflicting guides', () => {
    const source = { ...owner };
    locks.remember(now, [source]);
    source.title = 'Changed';
    for (const replacement of [source, { ...owner, programId: next.programId }, { ...owner,
      airingId: next.airingId }, { ...owner, startsAt: '2026-12-14T04:40:00Z' }]) {
      expect(locks.remember(now, [replacement])).toBeFalse();
      expect(locks.accepts(owner, { ...reserved, liveWindow: replacement })).toBeFalse();
    }
    const before = Date.parse('2026-12-14T04:00:00Z');
    expect(locks.remember(before, [{ ...owner, startsAt: '2026-12-14T04:10:00Z',
      endsAt: '2026-12-14T04:20:00Z' }])).toBeFalse();
    expect(locks.windows).toEqual([owner]);
    expect(locks.accepts(owner, { ...reserved, liveWindow: { ...owner, startsAt: '2026-12-14T04:30:00+00:00' } }))
      .toBeTrue();
  });

  it('keeps a moved slot across reload and Eastern midnight even when a week or guide arrives late', () => {
    const before = '2026-12-14T04:00:00Z';
    const future: ChannelGuide = { ...reserved, kind: 'empty', startsAt: null, endsAt: null, reservations: [],
      serverTime: before, nextTransitionAt: owner.startsAt, corrections: [] };
    expect(locks.reconcile(future)).toBeTrue();
    locks.remember(Date.parse(before), [owner]);
    const moved = { ...owner, startsAt: next.startsAt, endsAt: next.endsAt };
    const change = { gameId: 18, version: 9, airingId: owner.airingId, programId: owner.programId,
      originalStartsAt: owner.startsAt, originalEndsAt: owner.endsAt, startsAt: moved.startsAt, endsAt: moved.endsAt };
    const corrected = { ...future, liveWindow: moved, nextTransitionAt: moved.startsAt,
      serverTime: '2026-12-14T04:01:00Z', corrections: [change] };
    expect(locks.reconcile(corrected)).toBeTrue();
    const restored = new LiveWindowLocks(18);
    const later = '2026-12-14T05:05:00Z';
    restored.remember(Date.parse(later), [owner]);
    expect(restored.windows).toEqual([moved]);
    expect(restored.reconcile(future)).toBeFalse();
    expect(restored.reconcile({ ...reserved, serverTime: later })).toBeFalse();
    expect(restored.reconcile({ ...corrected, serverTime: later, corrections: [] })).toBeFalse();
    expect(restored.reconcile({ ...corrected, serverTime: later, liveWindow: { ...moved, title: 'Other' } })).toBeFalse();
    expect(restored.reconcile({ ...corrected, serverTime: later })).toBeTrue();
    expect(restored.windows).toEqual([moved]);
  });

  it('reconciles a missed pair of moves after the earlier correction has expired', () => {
    const before = '2026-12-14T06:00:00Z';
    const first = { ...owner, startsAt: '2026-12-14T07:00:00Z', endsAt: '2026-12-14T08:00:00Z' };
    const second = { ...next, startsAt: first.endsAt, endsAt: '2026-12-14T09:00:00Z' };
    expect(locks.reconcile({ ...reserved, kind: 'empty', startsAt: null, endsAt: null, reservations: [],
      serverTime: before, nextTransitionAt: first.startsAt, liveWindow: first, corrections: [] })).toBeTrue();
    locks.remember(Date.parse(before), [first, second]);
    // While hidden, both reservations move 30 minutes earlier. Only the
    // second chain remains once the first reservation's original end passes.
    const bounds = { startsAt: '2026-12-14T07:30:00Z', endsAt: '2026-12-14T08:30:00Z' };
    const moved = { ...second, ...bounds };
    const corrections = [{ gameId: 18, version: 8, airingId: second.airingId, programId: second.programId,
      originalStartsAt: second.startsAt, originalEndsAt: second.endsAt, ...bounds }];
    const current = { ...reserved, ...bounds, serverTime: '2026-12-14T08:05:00Z', liveWindow: moved,
      reservations: [bounds], nextTransitionAt: bounds.endsAt, corrections };
    const restored = new LiveWindowLocks(18);
    expect(restored.reconcile({ ...current, serverTime: '2026-12-14T07:59:59Z' })).toBeFalse();
    expect(restored.reconcile({ ...current, liveWindow: { ...moved, title: 'Wrong title' } })).toBeFalse();
    expect(restored.windows).toEqual([first, second]);
    expect(restored.reconcile(current)).toBeTrue();
    expect(restored.windows).toEqual([moved]);
    expect(restored.accepts(moved, current)).toBeTrue();
  });

  it('keeps the reclaimed original and revision through extension, reload and a provider break', () => {
    const first = { ...decision(3, 0, original), corrections: [] };
    expect(locks.reconcile(first)).toBeTrue();
    locks.remember(now, [owner]);
    expect(locks.accepts(owner, first)).toBeTrue();
    const bounds = { ...interval, endsAt: next.endsAt };
    const extended = { ...owner, ...bounds };
    const corrections = [{ gameId: 18, version: 1, airingId: owner.airingId, programId: owner.programId,
      originalStartsAt: owner.startsAt, originalEndsAt: owner.endsAt, ...bounds }];
    const updated = (sample: ChannelGuide) => ({ ...sample, ...bounds, corrections,
      liveWindow: extended, reservations: [bounds], nextTransitionAt: sample.live[0]?.expiresAt ?? bounds.endsAt });
    const onBreak = updated(decision(3, 1));
    expect(locks.reconcile(onBreak)).toBeTrue();
    expect(locks.accepts(extended, onBreak)).toBeTrue();
    const restored = new LiveWindowLocks(18);
    restored.remember(now + 2000, [owner]);
    expect(restored.windows).toEqual([extended]);
    expect(restored.accepts(extended, updated(decision(2, 2, alternate)))).toBeFalse();
    expect(restored.accepts(extended, updated(decision(3, 3, alternate)))).toBeFalse();
    expect(restored.accepts(extended, updated(decision(3, 4, original)))).toBeTrue();
  });

  it('keeps the source pin if the extension arrives on the old end boundary read', () => {
    expect(locks.reconcile({ ...live(original), corrections: [] })).toBeTrue();
    locks.remember(now, [owner]);
    expect(locks.accepts(owner, live(original))).toBeTrue();
    locks.remember(Date.parse(owner.endsAt), []);
    const bounds = { ...interval, endsAt: next.endsAt };
    const extended = { ...owner, ...bounds };
    const corrections = [{ gameId: 18, version: 11, airingId: owner.airingId, programId: owner.programId,
      originalStartsAt: owner.startsAt, originalEndsAt: owner.endsAt, ...bounds }];
    const renewed = (source: LiveStream) => ({
      ...live({ ...source, verifiedAt: owner.endsAt, expiresAt: next.endsAt }), serverTime: owner.endsAt,
      ...bounds, liveWindow: extended, reservations: [bounds], corrections
    });
    expect(locks.reconcile(renewed(original))).toBeTrue();
    expect(locks.windows).toEqual([extended]);
    expect(locks.accepts(extended, renewed(alternate))).toBeFalse();
    expect(locks.accepts(extended, renewed(original))).toBeTrue();
  });

  it('reconciles a skipped original reclaim and extension together without extending a backup', () => {
    const first = { ...decision(2, 0, alternate), corrections: [] };
    expect(locks.reconcile(first)).toBeTrue();
    locks.remember(now, [owner]);
    expect(locks.accepts(owner, first)).toBeTrue();
    const bounds = { ...interval, endsAt: next.endsAt };
    const extended = { ...owner, ...bounds };
    const corrections = [{ gameId: 18, version: 11, airingId: owner.airingId, programId: owner.programId,
      originalStartsAt: owner.startsAt, originalEndsAt: owner.endsAt, ...bounds }];
    const edit = { ...bounds, liveWindow: extended, reservations: [bounds], corrections };
    expect(locks.reconcile({ ...decision(2, 1, alternate), ...edit })).toBeFalse();
    expect(locks.windows).toEqual([owner]);
    const guide = { ...decision(3, 2, original), ...edit };
    expect(locks.reconcile(guide)).toBeTrue();
    expect(locks.accepts(extended, guide)).toBeTrue();
    expect(locks.accepts(extended, { ...decision(2, 3, alternate), ...edit })).toBeFalse();
  });

  it('requires fresh evidence for a single game and session before pinning a source', () => {
    locks.remember(now, [owner]);
    for (const change of [{ gameId: 19 }, { liveWindow: null }, { live: [twitch, youtube] }, { live: [] },
      { kind: 'replay' as const }, { serverTime: twitch.expiresAt }, { offsetSeconds: 0 }]) {
      expect(locks.accepts(owner, { ...live(), ...change })).toBeFalse();
    }
    expect(locks.accepts(owner, reserved)).toBeTrue();
    expect(locks.accepts(owner, live(youtube))).toBeTrue();
    expect(locks.accepts(owner, live({ ...youtube, key: 'synthetic_3', sessionId: 'synthetic_3' }))).toBeFalse();
    expect(locks.accepts(owner, live({ ...twitch, key: youtube.key }))).toBeFalse();
  });

  it('persists only public ownership and source across reload, standby and session rotation', () => {
    locks.remember(now, [owner]);
    expect(locks.accepts(owner, live())).toBeTrue();
    const data = [...storage.values()][0];
    expect(data).not.toContain(twitch.sessionId);
    expect(data).not.toContain('evidence');
    expect(new LiveWindowLocks(19).remember(now, [])).toBeFalse();
    const reload = new LiveWindowLocks(18);
    expect(reload.remember(now, [{ ...owner, title: 'Replacement' }])).toBeTrue();
    expect(reload.windows).toEqual([owner]);
    expect(reload.accepts(owner, reserved)).toBeTrue();
    expect(reload.accepts(owner, live({ ...twitch, sessionId: 'session-2' }))).toBeTrue();
    expect(reload.accepts(owner, live({ ...twitch, key: 'other' }))).toBeFalse();
    expect(reload.accepts(owner, live(youtube))).toBeFalse();
  });

  it('pins alternate session, account and key through standby and ignores equal-time contradictions', () => {
    locks.remember(now, [owner]);
    expect(locks.accepts(owner, decision(2, 0, alternate))).toBeTrue();
    expect(locks.accepts(owner, decision(2, 1))).toBeTrue();
    expect(locks.accepts(owner, decision(2, 1, alternate))).toBeFalse();
    for (const change of [{key: 'substitute'}, {sessionId: 'different'}, {broadcasterId: '9876'}]) {
      expect(locks.accepts(owner, decision(2, 2, { ...alternate, ...change }))).toBeFalse();
    }
    const renewed = decision(2, 3, { ...alternate, title: 'Commentary' });
    expect(locks.accepts(owner, { ...renewed, missedStart: {
      ...renewed.missedStart!, since: '2026-12-14T04:35:01Z'
    } })).toBeFalse();
    expect(locks.accepts(owner, renewed)).toBeTrue();
    expect(locks.accepts(owner, decision(1, 4))).toBeFalse();
    expect(locks.accepts(owner, decision(3, 2, original))).toBeFalse();
    expect(locks.accepts(owner, decision(3, 4, original))).toBeTrue();
    expect(locks.accepts(owner, decision(3, 5))).toBeTrue();
    expect(locks.accepts(owner, decision(3, 6, alternate))).toBeFalse();
    expect(locks.accepts(owner, decision(3, 7, { ...original, broadcasterId: '555' }))).toBeFalse();
    expect(locks.accepts(owner, decision(3, 8, original))).toBeTrue();
  });

  it('carries only restrictions through reload and between the paired viewers, expiring at the owner end', () => {
    locks.remember(now, [owner]);
    expect(locks.accepts(owner, decision(2, 1, alternate))).toBeTrue();
    const child = new LiveWindowLocks(18);
    child.remember(now, []);
    expect(child.accepts(owner, decision(2, 2, { ...alternate, sessionId: 'different' }))).toBeFalse();
    expect(child.accepts(owner, decision(3, 3))).toBeTrue();
    const saved = child.restriction(child.windows[0])!;
    expect(locks.merge({ ...saved, owner: next }, now, false)).toBeFalse();
    expect(locks.merge(saved, now, false)).toBeTrue();
    expect(locks.accepts(owner, decision(2, 4, alternate))).toBeFalse();
    expect(locks.accepts(owner, { ...live(), serverTime: decision(3, 5).serverTime })).toBeFalse();
    expect(locks.accepts(owner, decision(3, 6, original))).toBeTrue();
    const reload = new LiveWindowLocks(18);
    reload.remember(now, []);
    expect(reload.accepts(owner, decision(3, 7, alternate))).toBeFalse();
    expect(reload.accepts(owner, decision(3, 7, { ...original, sessionId: 'renewed' }))).toBeTrue();
    expect(reload.remember(Date.parse(interval.endsAt), [])).toBeTrue();
    expect(storage.size).toBe(0);
  });

  it('protects an airing first seen by a pop-out and confirms a shared batch only once', () => {
    const child = new LiveWindowLocks(18);
    child.remember(now, [owner]);
    const guide = decision(2, 2, alternate);
    expect(child.accepts(owner, guide)).toBeTrue();
    const message = child.restriction(child.windows[0]);
    storage.clear(); // Session storage is independent after the pop-out opens.
    expect(locks.merge(message, now, true)).toBeTrue();
    expect(locks.windows).toEqual([owner]);
    expect(locks.accepts(owner, decision(2, 2))).toBeFalse();
    expect(locks.accepts(owner, decision(2, 2, original))).toBeFalse();
    expect(locks.accepts(owner, guide)).toBeTrue();
    expect(locks.accepts(owner, guide)).toBeFalse();
    expect(locks.accepts(owner, decision(1, 3))).toBeFalse();
  });

  it('never opens a backup after an ordinary claim and allows an immediate skip to original', () => {
    locks.remember(now, [owner]);
    expect(locks.accepts(owner, live(original))).toBeTrue();
    expect(locks.accepts(owner, decision(2, 1, alternate))).toBeFalse();
    expect(locks.accepts(owner, decision(3, 2, original))).toBeTrue();
    expect(locks.accepts(owner, decision(2, 3, alternate))).toBeFalse();
  });

  it('ignores malformed storage and tolerates blocked reads and writes', () => {
    locks.remember(now, [owner]);
    const key = [...storage.keys()][0];
    for (const bad of ['{', 'null', '[{}]', JSON.stringify([{ owner: { ...owner, airingId: '' } }]),
      JSON.stringify([{ owner, source: { provider: 'twitch', key: '../unsafe' } }])]) {
      storage.set(key, bad);
      expect(new LiveWindowLocks(18).remember(now, [])).toBeFalse();
    }
    (Storage.prototype.getItem as jasmine.Spy).and.throwError('blocked');
    (Storage.prototype.setItem as jasmine.Spy).and.throwError('full');
    const blocked = new LiveWindowLocks(18);
    expect(blocked.remember(now, [owner])).toBeTrue();
    expect(blocked.accepts(owner, live())).toBeTrue();
    expect(blocked.accepts(owner, live(youtube))).toBeFalse();
  });
});
