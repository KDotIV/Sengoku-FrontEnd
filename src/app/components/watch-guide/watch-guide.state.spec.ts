import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { environment } from '../../../environments/environment-api';
import { ChannelGuide, LiveStream, ReplaySlot } from '../../services/watch-guide.models';
import { weekFixture } from '../../services/watch-week.fixture';
import { WatchGuideState } from './watch-guide.state';
import { WatchGuideWindow } from './watch-guide-window';

const lineup = [{ gameId: 18, name: 'Test One' }, { gameId: 27, name: 'Test Two' }];
const at = (seconds: number) => new Date(Date.UTC(2026, 11, 12, 18, 0, seconds)).toISOString();
const empty = (seconds = 0, gameId = 18): ChannelGuide => ({
  gameId, version: 3, kind: 'empty', serverTime: at(seconds), startsAt: null, endsAt: null,
  publishedAt: null, reservations: [], slots: [], live: [], replay: null, offsetSeconds: null, nextTransitionAt: null
});

function replay(seconds = 0, start = 0): ChannelGuide {
  const slot: ReplaySlot = {
    startsAt: at(start), endsAt: at(start + 1800),
    video: {
      provider: 'twitch', gameId: 18, tournamentId: 111, videoId: '222', broadcasterId: '333',
      title: 'Test recording', durationSeconds: 1800, verifiedAt: at(-10), validUntil: at(7200), available: true
    }
  };
  return {
    ...empty(seconds), kind: 'replay', publishedAt: at(-1), startsAt: slot.startsAt, endsAt: slot.endsAt,
    slots: [slot], replay: slot, offsetSeconds: seconds - start, nextTransitionAt: slot.endsAt
  };
}

const stream: LiveStream = {
  provider: 'twitch', key: 'test_live', sessionId: '444', broadcasterId: null,
  title: null, evidence: 'curated', verifiedAt: at(-5), expiresAt: at(170)
};
const other: LiveStream = { ...stream, provider: 'youtube', key: 'synthetic_2', sessionId: 'synthetic_2' };
const live = (seconds: number, items = [stream, other]): ChannelGuide => ({
  ...empty(seconds), kind: 'live', live: items, nextTransitionAt: items[0].expiresAt
});
const owner = {
  kind: 'plannedLive' as const, title: 'Winter League', startsAt: at(10), endsAt: at(50),
  airingId: '00000001-0001-4000-8000-000000000001', programId: '00000001-0002-4000-8000-000000000002'
};
function coverage(seconds: number, source: LiveStream | null = stream): ChannelGuide {
  const { startsAt, endsAt } = owner;
  return { ...empty(seconds), startsAt, endsAt, liveWindow: owner, reservations: [{ startsAt, endsAt }],
    kind: source ? 'live' : 'reserved', live: source ? [source] : [], nextTransitionAt: endsAt };
}

describe('Connected TV_FGC state', () => {
  let state: WatchGuideState;
  let http: HttpTestingController;
  let hidden: boolean;
  let receiveRestriction: (id: number, data: unknown) => void;
  const url = environment.junesApiUrl + '/api/tv/channels';
  const catalogue = () => http.expectOne(url);
  const read = (gameId = 18) => http.expectOne(url + '/' + gameId + '/guide?missedStart=1&corrections=2');
  const offline = { status: 503, statusText: 'Unavailable' };
  const limited = { status: 429, statusText: 'Too Many Requests' };
  const visibility = (hide: boolean) => {
    hidden = hide;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  function scenario(check: () => void, gameId?: string, savedId: string | null = null) {
    return fakeAsync(() => {
      hidden = false;
      spyOnProperty(document, 'hidden').and.callFake(() => hidden);
      const start = Date.now();
      spyOn(performance, 'now').and.callFake(() => Date.now() - start);
      spyOn(Storage.prototype, 'getItem').and.returnValue(savedId);
      spyOn(Storage.prototype, 'setItem');
      spyOn(Storage.prototype, 'removeItem');
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), WatchGuideState,
        { provide: WatchGuideWindow, useValue: { compact: gameId !== undefined, gameId, initial: {},
          onRestriction: (receive: typeof receiveRestriction) => {
            receiveRestriction = receive;
            return () => {};
          }, shareRestriction: () => {} } }] });
      http = TestBed.inject(HttpTestingController);
      state = TestBed.inject(WatchGuideState);
      try {
        check();
        http.verify();
      } finally {
        TestBed.resetTestingModule();
      }
    }, { flush: false });
  }

  it('coalesces concurrent retries and limits rapid repeats independently per resource', scenario(() => {
    const initial = catalogue();
    state.retry();
    expect(initial.cancelled).toBeFalse();
    initial.flush(lineup);
    read().flush(null, offline);
    tick(400);
    read(27).flush(null, offline);
    state.retry(18);
    const pending = read();
    state.retry(18);
    expect(pending.cancelled).toBeFalse();
    pending.flush(null, offline);
    state.retry(27);
    read(27).flush(empty(2, 27));
    state.retry();
    catalogue().flush(lineup);
    tick(399);
    state.retry(18);
    state.retry();
    http.expectNone(() => true);
    tick(1);
    state.retry(18);
    read().flush(replay(5));
    expect(state.media()?.offsetSeconds).toBe(5);
  }));

  it('keeps only the latest rapid replay selection and never plays a stale tune', scenario(() => {
    const games = [...lineup, { gameId: 33, name: 'Test Three' }];
    const recording = (gameId: number, seconds = 0) => {
      const guide = replay(seconds);
      guide.gameId = gameId;
      guide.replay!.video.gameId = gameId;
      return guide;
    };
    catalogue().flush(games);
    for (const item of games) {
      if (item !== games[0]) tick(400);
      read(item.gameId).flush(recording(item.gameId));
    }
    state.select(27);
    read(27).flush(recording(27, 1));
    state.select(18);
    state.select(33);
    expect(state.selected()?.channel.gameId).toBe(33);
    expect(state.media()).toBeNull();
    tick(399);
    http.expectNone(() => true);
    tick(1);
    read(33).flush(recording(33, 4));
    expect(state.media()?.offsetSeconds).toBe(4);
    state.select(18);
    visibility(true);
    tick(1000);
    http.expectNone(() => true);
  }));

  it('keeps a pending tune off air when the scheduled poll starts first', scenario(() => {
    catalogue().flush(lineup);
    read().flush(replay());
    const second = replay();
    second.gameId = second.replay!.video.gameId = 27;
    tick(400);
    read(27).flush(second);
    tick(29_400);
    state.select(27);
    read(27).flush(second);
    state.select(18);
    tick(200);
    const fresh = read();
    tick(300);
    expect(state.media()).toBeNull();
    expect(fresh.cancelled).toBeFalse();
    fresh.flush(live(31));
    expect(state.media()?.kind).toBe('live');
  }));

  it('combines reconnect bursts without replacing a slow read and drops pending work on hide', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay());
    const online = () => window.dispatchEvent(new Event('online'));
    state.retry(18);
    const slow = read();
    for (let n = 0; n < 10; n++) online();
    tick(399);
    http.expectNone(() => true);
    tick(1);
    expect(slow.cancelled).toBeFalse();
    catalogue().flush(lineup.slice(0, 1));
    slow.flush(live(5));
    expect(state.media()?.kind).toBe('live');
    online();
    visibility(true);
    tick(400);
    http.expectNone(() => true);
  }));

  it('issues one fresh read when a cooldown and a program end together', scenario(() => {
    catalogue().flush(lineup);
    tick(400);
    read(27).flush(null, { ...limited, headers: { 'Retry-After': '3' } });
    read().flush(replay(1797));
    tick(3000);
    expect(state.media()).toBeNull();
    read().flush(empty(1800));
    tick(400);
    read(27).flush(empty(3, 27));
    expect(state.selected()?.guide?.kind).toBe('empty');
  }));

  it('honors the longest Junes 429 across reads, retries and reconnects, then recovers once', scenario(() => {
    catalogue().flush(lineup);
    read().flush(replay());
    tick(400);
    read(27).flush(empty(0, 27));
    state.retry(18);
    state.retry(27);
    read().flush(null, { ...limited, headers: { 'Retry-After': '12' } });
    read(27).flush(null, { ...limited, headers: { 'Retry-After': '3' } });
    expect(state.limited()).toBeTrue();
    expect(state.media()).toBeNull();
    tick(5000);
    state.retry();
    state.retry(18);
    window.dispatchEvent(new Event('online'));
    tick(6999);
    http.expectNone(() => true);
    tick(1);
    read().flush(live(12));
    tick(400);
    read(27).flush(empty(12, 27));
    expect(state.limited()).toBeFalse();
    expect(state.media()?.kind).toBe('live');
  }));

  it('expires programming during a missing-header cooldown and does not wake a hidden viewer', scenario(() => {
    catalogue().flush(lineup);
    read().flush(replay(1797));
    tick(400);
    read(27).flush(null, limited);
    expect(state.media()?.kind).toBe('replay');
    tick(3000);
    expect(state.media()).toBeNull();
    visibility(true);
    tick(5000);
    visibility(false);
    tick(51_999);
    http.expectNone(() => true);
    visibility(true);
    tick(5000);
    http.expectNone(() => true);
    visibility(false);
    read().flush(empty(1870));
    tick(400);
    read(27).flush(empty(1870, 27));
    expect(state.selected()?.guide?.kind).toBe('empty');
    expect(state.limited()).toBeFalse();
  }));

  it('backs off after catalogue throttling and only rejoins the pop-out game', scenario(() => {
    catalogue().flush(null, { ...limited, headers: { 'Retry-After': '8' } });
    state.retry();
    tick(7999);
    http.expectNone(() => true);
    tick(1);
    catalogue().flush(lineup);
    read().flush(replay(8));
    expect(state.media()?.offsetSeconds).toBe(8);
  }, '18'));

  it('refreshes only the pop-out channel and stops reads while hidden', scenario(() => {
    catalogue().flush([lineup[1], lineup[0]]);
    read().flush(replay());
    expect(state.channelIndex()).toBe(1);
    expect(state.rows().length).toBe(1);
    for (const seconds of [30, 60, 90]) {
      tick(30_000);
      read().flush(replay(seconds));
      http.expectNone(() => true);
    }
    visibility(true);
    tick(90_000);
    http.expectNone(() => true);
    expect(state.media()).toBeNull();
    visibility(false);
    catalogue().flush(lineup);
    read().flush(replay(180));
    expect(state.media()?.offsetSeconds).toBe(180);
  }, '18'));

  it('does not substitute another channel when a pop-out game is absent', scenario(() => {
    catalogue().flush(lineup);
    expect(state.rows()).toEqual([]);
    expect(state.media()).toBeNull();
    http.expectNone(() => true);
  }, '999'));

  it('initially tunes in to programming and leaves a manual selection alone on later reads', scenario(() => {
    catalogue().flush(lineup);
    tick(400);
    read(27).flush(empty(0, 27));
    expect(state.selected()).toBeNull();
    read().flush(replay());
    expect(state.media()?.offsetSeconds).toBe(0);
    state.select(27);
    state.retry(18);
    read().flush(live(1));
    expect(state.selected()?.channel.gameId).toBe(27);
    expect(state.media()).toBeNull();
    expect(state.rows().length).toBe(2);
  }));

  it('preserves eligible live sessions across metadata updates, reorder and player end', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(live(0, [other, stream]));
    expect(state.live()?.sessionId).toBe(stream.sessionId);
    state.selectLive(other);
    const identity = state.media()?.identity;
    expect(state.media()?.id).toBe(other.key);
    state.ended();
    read().flush(live(5, [stream, { ...other, title: 'Changed title' }]));
    expect(state.media()?.identity).toEqual(identity);
    expect(state.live()?.title).toBe('Changed title');
    state.retry(18);
    read().flush(live(10, [stream]));
    expect(state.media()?.id).toBe(stream.key);
  }));

  it('keeps an early user choice and checks a replay for live takeover before tuning back in', scenario(() => {
    catalogue().flush(lineup);
    read().flush(replay());
    state.select(27);
    read(27).flush(empty(0, 27));
    expect(state.selected()?.channel.gameId).toBe(27);
    state.select(18);
    expect(state.media()).toBeNull();
    tick(400);
    read().flush(live(10));
    expect(state.media()?.kind).toBe('live');
  }));

  it('refreshes the clock without replacing the player and drops withdrawals at the same version', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay());
    const identity = state.media()?.identity;
    tick(30_000);
    read().flush(replay(30));
    expect(state.media()?.identity).toBe(identity);
    expect(state.media()?.offsetSeconds).toBe(30);
    state.retry(18);
    read().flush(replay(40));
    expect(state.media()?.identity).toBe(identity);
    expect(state.media()?.startedAt).toBe(-10_000);
    expect(state.media()?.offsetSeconds).toBe(40);
    tick(400);
    state.retry(18);
    read().flush(empty(41));
    expect(state.media()).toBeNull();
    expect(state.selected()?.guide?.kind).toBe('empty');
  }));

  it('holds one owner across same-version substitutions, hidden resume, failure and source recovery', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(coverage(10));
    const identity = state.media()?.identity;
    expect(identity).toBeDefined();
    for (const replacement of [replay(11), coverage(12, other),
        { ...coverage(13), liveWindow: { ...owner, title: 'Rival tournament' } }, coverage(14, null)]) {
      tick(1000);
      state.retry(18);
      read().flush(replacement);
      expect(state.media()).toBeNull();
      expect(state.selected()?.owner).toEqual(owner);
    }
    visibility(true);
    tick(5000);
    http.expectNone(() => true);
    visibility(false);
    read().flush(replay(19));
    expect(state.media()).toBeNull();
    tick(1000);
    state.retry(18);
    read().flush(null, offline);
    expect(state.selected()?.owner).toEqual(owner);
    // A conflicting response followed by a 503 is two consecutive failures.
    tick(9999);
    http.expectNone(() => true);
    tick(1);
    read().flush(coverage(30, { ...stream, sessionId: 'new-session', title: 'Intermission' }));
    expect(state.media()?.identity).toBe(identity);
    expect(state.selected()?.owner?.title).toBe(owner.title);
  }));

  it('continues live and replay without a new player or guide request on ordinary week updates', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay(0));
    const week = structuredClone(weekFixture);
    week.days[0].programs = [owner];
    const recording = state.media()?.identity;
    state.rememberWeek({ ...week, serverTime: at(1) }, performance.now());
    expect(state.media()?.identity).toBe(recording);
    expect(state.media()?.kind).toBe('replay');
    http.expectNone(() => true);
    tick(9000);
    read().flush(coverage(10));
    const broadcast = state.media()?.identity;
    expect(state.media()?.kind).toBe('live');
    for (const programs of [[owner], [], [{ ...owner, title: 'Stale name' }]]) {
      week.days[0].programs = programs;
      state.rememberWeek({ ...week, serverTime: at(11), scheduleRevision: ++week.scheduleRevision }, performance.now());
      expect(state.media()?.identity).toBe(broadcast);
      expect(state.selected()?.owner?.title).toBe(owner.title);
      http.expectNone(() => true);
    }
  }));

  it('stops an unprotected player on a paired restriction, then waits for its own matching response', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay());
    expect(state.media()?.kind).toBe('replay');
    tick(1000);
    state.retry(18);
    const pending = read();
    const reservation = { startsAt: at(-300), endsAt: at(600) };
    const active = { ...owner, ...reservation };
    const source = { ...stream, broadcasterId: '555' };
    const progress = { revision: 2, since: at(0), serverTime: at(1), standby: false, backup: source };
    receiveRestriction(18, { owner: active, progress });
    expect(state.media()).toBeNull();
    expect(state.selected()?.owner).toEqual(active);
    http.expectNone(() => true);
    pending.flush({ ...live(1, [source]), ...reservation, liveWindow: active, reservations: [reservation],
      missedStart: { airingId: active.airingId, revision: 2, since: at(0), selection: 'backup-live' } });
    expect(state.media()?.id).toBe(source.key);
    receiveRestriction(18, { owner: active, progress: { ...progress, serverTime: at(2), standby: true } });
    expect(state.media()).toBeNull();
    http.expectNone(() => true);
  }));

  for (const compact of [false, true]) {
    it('waits for the guide to switch a delayed bracket directly to backup live and back in ' +
        (compact ? 'the pop-out' : 'the guide'), scenario(() => {
      catalogue().flush(lineup.slice(0, 1));
      const bounds = { startsAt: at(-270), endsAt: at(600) };
      const active = { ...owner, ...bounds };
      const held: ChannelGuide = { ...empty(), ...bounds, kind: 'reserved', liveWindow: active,
        reservations: [bounds], nextTransitionAt: bounds.endsAt };
      read().flush(held);
      expect(state.selected()?.owner).toEqual(active);
      expect(state.media()).toBeNull();

      // Five minutes alone cannot release a shared stream with an unconfirmed game.
      tick(30_000);
      read().flush({ ...held, serverTime: at(30) });
      expect(state.media()).toBeNull();
      tick(30_000);
      const miss = { airingId: active.airingId, since: at(55) };
      const backup = { ...stream, broadcasterId: '555', verifiedAt: at(55) };
      read().flush({ ...held, kind: 'live', serverTime: at(60), live: [backup], nextTransitionAt: backup.expiresAt,
        missedStart: { ...miss, revision: 2, selection: 'backup-live' } });
      expect(state.media()?.id).toBe(backup.key);
      expect(state.selected()?.owner).toEqual(active);

      tick(30_000);
      const original = { ...stream, key: 'original', sessionId: '777', broadcasterId: '666', verifiedAt: at(85) };
      read().flush({ ...held, kind: 'live', serverTime: at(90), live: [original], nextTransitionAt: original.expiresAt,
        missedStart: { ...miss, revision: 3, selection: 'original' } });
      expect(state.media()?.id).toBe(original.key);
      expect(state.selected()?.owner).toEqual(active);
    }, compact ? '18' : undefined));

    it('keeps missed-start progress across week updates, hidden resume, expiry and failure in ' +
        (compact ? 'the pop-out' : 'the guide'), scenario(() => {
      catalogue().flush(lineup.slice(0, 1));
      const active = { ...owner, startsAt: at(-300), endsAt: at(600) };
      const miss = { airingId: owner.airingId, since: at(0) };
      const reservation = { startsAt: active.startsAt, endsAt: active.endsAt };
      const source = replay(1, -1500);
      source.replay!.video.verifiedAt = at(-1600);
      const fragment = { ...source.replay!, startsAt: miss.since, sourceStartsAt: source.startsAt };
      const recording: ChannelGuide = {
        ...source, startsAt: fragment.startsAt, slots: [fragment], replay: fragment, liveWindow: active,
        missedStart: { ...miss, revision: 1, selection: 'backup-replay' }
      };
      read().flush(recording);
      expect(state.media()?.offsetSeconds).toBe(1501);
      expect(state.media()?.startedAt).toBe(-1_501_000);
      const week = structuredClone(weekFixture);
      week.days[0].programs = [active, { ...owner, startsAt: at(700), endsAt: at(780),
        airingId: '00000001-0001-4000-8000-000000000009' }];
      state.rememberWeek({ ...week, serverTime: at(1) }, performance.now());
      expect(state.media()?.kind).toBe('replay');
      http.expectNone(() => true);
      const alternate = { ...stream, broadcasterId: '555', expiresAt: at(8), verifiedAt: at(1) };
      const backup: ChannelGuide = { ...live(2, [alternate]), ...reservation, liveWindow: active,
        reservations: [reservation], missedStart: { ...miss, revision: 2, selection: 'backup-live' } };
      tick(1000);
      state.retry(18);
      read().flush(backup);
      expect(state.media()?.kind).toBe('live');
      tick(6000);
      expect(state.media()).toBeNull();
      read().flush(null, offline);
      visibility(true);
      tick(1000);
      visibility(false);
      if (compact) catalogue().flush(lineup.slice(0, 1));
      read().flush({ ...recording, serverTime: at(9), offsetSeconds: 1509 });
      expect(state.media()).toBeNull();
      expect(state.selected()?.owner).toEqual(active);
      const reclaim = { ...alternate, key: 'original', broadcasterId: '666', expiresAt: at(32) };
      tick(1000);
      state.retry(18);
      read().flush({ ...backup, live: [reclaim], serverTime: at(10), nextTransitionAt: reclaim.expiresAt,
        missedStart: { ...miss, revision: 3, selection: 'original' } });
      expect(state.media()?.id).toBe('original');
      expect(state.media()?.kind).toBe('live');
    }, compact ? '18' : undefined));
  }

  it('vetoes stale and rival guides inside a weekly lock, never playing from weekly metadata', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay(0));
    const week = structuredClone(weekFixture);
    week.serverTime = at(0);
    week.days[0].programs = [owner];
    state.rememberWeek(week, performance.now());
    expect(state.media()?.kind).toBe('replay');
    tick(1000);
    // A schedule clock can cross the start while the window identity stays unchanged.
    state.rememberWeek({ ...week, serverTime: at(10) }, performance.now());
    expect(state.media()).toBeNull();
    expect(state.selected()?.owner).toEqual(owner);
    read().flush(replay(10));
    expect(state.media()).toBeNull();
    week.days[0].programs = [{ ...owner, title: 'Another event' }];
    state.rememberWeek({ ...week, serverTime: at(11) }, performance.now());
    expect(state.selected()?.owner).toEqual(owner);
    tick(5000);
    read().flush(coverage(16));
    expect(state.media()?.kind).toBe('live');
  }));

  for (const compact of [false, true]) {
    it('holds corrected times across a hidden resume, stale week and missing chain in ' +
        (compact ? 'pop-out' : 'main'), scenario(() => {
      catalogue().flush(lineup.slice(0, 1));
      read().flush({ ...empty(), liveWindow: owner, nextTransitionAt: owner.startsAt, corrections: [] });
      visibility(true);
      tick(12_000);
      http.expectNone(() => true);
      visibility(false);
      if (compact) catalogue().flush(lineup.slice(0, 1));
      const moved = { ...owner, startsAt: at(20), endsAt: at(60) };
      const correction = { version: 4, gameId: 18, airingId: owner.airingId, programId: owner.programId,
        originalStartsAt: owner.startsAt, originalEndsAt: owner.endsAt, startsAt: moved.startsAt, endsAt: moved.endsAt };
      const response = { ...empty(12), liveWindow: moved, nextTransitionAt: moved.startsAt, corrections: [correction] };
      read().flush(response);
      expect(state.selected()?.windows).toEqual([moved]);
      expect(state.selected()?.owner).toBeUndefined();
      const week = structuredClone(weekFixture);
      week.days[0].programs = [owner];
      state.rememberWeek({ ...week, serverTime: at(12) }, performance.now());
      expect(state.selected()?.windows).toEqual([moved]);
      state.retry(18);
      read().flush({ ...coverage(13), corrections: [] });
      expect(state.media()).toBeNull();
      expect(state.selected()?.status).toBe('unavailable');
      tick(5000);
      read().flush({ ...response, serverTime: at(17) });
      tick(3000);
      const bounds = { startsAt: moved.startsAt, endsAt: moved.endsAt };
      read().flush({ ...coverage(20), ...bounds, liveWindow: moved, reservations: [bounds],
        corrections: [correction], nextTransitionAt: bounds.endsAt });
      expect(state.media()?.id).toBe(stream.key);
      expect(state.selected()?.owner).toEqual(moved);
    }, compact ? '18' : undefined));
  }

  it('keeps the player through its own expiry when the other window announces an extension', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush({ ...coverage(40), corrections: [] });
    const prior = state.media();
    expect(prior?.kind).toBe('live');
    tick(1000);
    const extend = { gameId: 18, version: 3, airingId: owner.airingId, programId: owner.programId,
      originalStartsAt: owner.startsAt, originalEndsAt: owner.endsAt, startsAt: owner.startsAt, endsAt: at(80) };
    receiveRestriction(18, { corrections: [extend], serverTime: at(41) });
    expect(state.selected()?.owner?.endsAt).toBe(at(80));
    expect(state.media()).toEqual(prior);
    http.expectNone(() => true);
    tick(9000);
    expect(state.media()).toBeNull();
    const bounds = { startsAt: owner.startsAt, endsAt: at(80) };
    read().flush({ ...coverage(50), ...bounds, liveWindow: { ...owner, ...bounds }, reservations: [bounds],
      nextTransitionAt: bounds.endsAt, corrections: [extend] });
    expect(state.media()?.identity).toBe(prior?.identity);
    expect(state.media()?.validUntil).toBe(40_000);
  }));

  it('accepts a paired restriction without starting a player or adding a request', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush({ ...empty(), liveWindow: owner, nextTransitionAt: owner.startsAt, corrections: [] });
    const correction = { gameId: 18, version: 2, airingId: owner.airingId, programId: owner.programId,
      originalStartsAt: owner.startsAt, originalEndsAt: owner.endsAt, startsAt: at(5), endsAt: at(45) };
    tick(1000);
    receiveRestriction(18, { corrections: [correction], serverTime: at(1) });
    expect(state.selected()?.windows?.[0].startsAt).toBe(at(5));
    expect(state.media()).toBeNull();
    http.expectNone(() => true);
    tick(4000);
    const pending = read();
    expect(state.media()).toBeNull();
    pending.flush({ ...replay(5), corrections: [] });
    expect(state.media()).toBeNull();
    expect(state.selected()?.owner?.endsAt).toBe(at(45));
  }));

  it('makes a single read at each protected edge and rejoins the original source clock', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    tick(200);
    const original = replay(0);
    const before = { ...original.replay!, sourceStartsAt: at(0), endsAt: owner.startsAt };
    read().flush({ ...original, slots: [before], replay: before, liveWindow: owner, nextTransitionAt: owner.startsAt });
    expect(state.media()?.kind).toBe('replay');
    tick(9800);
    expect(state.media()).toBeNull();
    http.expectNone(() => true);
    tick(100);
    const opening = read();
    expect(state.selected()?.owner).toEqual(owner);
    tick(200);
    expect(opening.cancelled).toBeFalse();
    opening.flush(coverage(10));
    tick(30_000);
    read().flush(coverage(40));
    tick(9800);
    expect(state.media()).toBeNull();
    const rejoin = read();
    tick(200);
    expect(rejoin.cancelled).toBeFalse();
    const after = { ...original.replay!, sourceStartsAt: at(0), startsAt: owner.endsAt };
    rejoin.flush({ ...replay(50), slots: [after], replay: after });
    expect(state.selected()?.owner).toBeUndefined();
    expect(state.media()?.offsetSeconds).toBe(50);
    expect(state.media()?.startedAt).toBe(200);
  }));

  it('keeps the boundary during cooldown and resumes only after a fresh owner read', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush({ ...empty(), liveWindow: owner, nextTransitionAt: owner.startsAt });
    state.retry(18);
    read().flush(null, { ...limited, headers: { 'Retry-After': '15' } });
    visibility(true);
    tick(9000);
    visibility(false);
    tick(1000);
    expect(state.selected()?.owner).toEqual(owner);
    expect(state.selected()?.clock).toBe(Date.parse(owner.startsAt));
    expect(state.media()).toBeNull();
    http.expectNone(() => true);
    tick(5000);
    catalogue().flush(lineup.slice(0, 1));
    read().flush(coverage(15));
    expect(state.media()?.id).toBe(stream.key);
  }, '18'));

  it('rechecks a dropped protected feed once and bounds provider offline loops', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(coverage(10));
    state.ended();
    expect(state.media()).toBeNull();
    read().flush(coverage(11));
    expect(state.media()?.id).toBe(stream.key);
    state.ended();
    expect(state.media()).toBeNull();
    http.expectNone(() => true);
    tick(30_000);
    read().flush(coverage(41));
    expect(state.media()?.id).toBe(stream.key);
  }));

  it('after a live interruption joins the newest slot at the returned offset', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay(1790));
    const first = state.media()?.identity;
    state.retry(18);
    const late = { ...stream, verifiedAt: at(1793), expiresAt: at(1850) };
    read().flush(live(1795, [late]));
    expect(state.media()?.kind).toBe('live');
    state.ended();
    read().flush(replay(1805, 1800));
    expect(state.media()?.kind).toBe('replay');
    expect(state.media()?.identity).not.toBe(first);
    expect(state.media()?.offsetSeconds).toBe(5);
  }));

  it('bounds transition time from request start and rechecks before resuming', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    tick(2000);
    read().flush(replay(1795));
    expect(state.selected()?.observedAt).toBe(1000);
    expect(state.media()?.startedAt).toBe(1000 - 1795000);
    expect(state.media()?.validUntil).toBe(5000);
    tick(2999);
    expect(state.media()?.offsetSeconds).toBe(1795);
    tick(1);
    expect(state.media()).toBeNull();
    read().flush(empty(1800));
    expect(state.selected()?.guide?.kind).toBe('empty');
    state.retry(18);
    tick(2000);
    read().flush(replay(3599, 1800));
    expect(state.media()).toBeNull();
    expect(state.selected()?.status).toBe('unavailable');
  }));

  it('shares active reads, rejects older revisions and replaces a slow read at expiry', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    const old = read();
    state.retry(18);
    expect(old.cancelled).toBeFalse();
    old.flush(replay(60));
    state.retry(18);
    read().flush({ ...empty(61), version: 2 });
    expect(state.media()?.kind).toBe('replay');
    tick(400);
    state.retry(18);
    read().flush(empty(59));
    expect(state.media()?.offsetSeconds).toBe(60);
    tick(59_599);
    const slow = read();
    expect(state.media()).not.toBeNull();
    tick(1);
    expect(slow.cancelled).toBeTrue();
    expect(state.media()).toBeNull();
    read().flush(empty(120));
    expect(state.selected()?.status).toBe('ready');
  }));

  it('prevents a repeated timestamp from renewing a live claim past its original expiry', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(live(0));
    tick(30_000);
    read().flush(live(0));
    tick(30_000);
    expect(state.media()).toBeNull();
    read().flush(live(0));
    expect(state.media()).toBeNull();
    expect(state.selected()?.status).toBe('unavailable');
  }));

  it('backs off on catalogue and guide failures without playing cached replays', scenario(() => {
    catalogue().flush(null, offline);
    expect(state.rosterStatus()).toBe('unavailable');
    tick(5000);
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay());
    state.retry(18);
    read().flush(null, offline);
    expect(state.media()).toBeNull();
    expect(state.selected()?.status).toBe('unavailable');
    tick(5000);
    read().flush(null, offline);
    tick(9999);
    http.expectNone(() => true);
    tick(1);
    read().flush(live(20));
    expect(state.media()?.kind).toBe('live');
  }));

  it('removes disabled channels and cancels their timers', scenario(() => {
    catalogue().flush(lineup);
    read().flush(replay());
    tick(400);
    read(27).flush(empty(0, 27));
    state.retry(18);
    read().flush(null, { status: 404, statusText: 'Not Found' });
    expect(state.media()).toBeNull();
    catalogue().flush(lineup.slice(1));
    expect(state.rows().length).toBe(1);
    expect(state.selected()?.channel.gameId).toBe(27);
    tick(10_000);
  }));

  it('pauses requests and playback while hidden, then refreshes on visibility and reconnect', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(live(0));
    state.retry(18);
    const active = read();
    visibility(true);
    expect(state.media()).toBeNull();
    expect(active.cancelled).toBeTrue();
    tick(90_000);
    http.expectNone(() => true);
    visibility(false);
    expect(state.media()).toBeNull();
    read().flush(replay(90));
    expect(state.media()?.offsetSeconds).toBe(90);
    window.dispatchEvent(new Event('online'));
    tick(400);
    catalogue().flush(lineup.slice(0, 1));
    read().flush(empty(95));
    expect(state.media()).toBeNull();
  }));

  it('paces eight initial guides, keeps the tuned game fresh, and defers offscreen polls', scenario(() => {
    const games = Array.from({ length: 8 }, (_, i) => ({ gameId: 18 + i, name: 'Test ' + i }));
    state.setVisible([]);
    catalogue().flush(games);
    read().flush(replay());
    for (const { gameId } of games.slice(1)) {
      tick(399);
      http.expectNone(() => true);
      tick(1);
      read(gameId).flush(empty(3, gameId));
    }
    expect(state.media()?.kind).toBe('replay');
    for (const seconds of [30, 60, 90, 120]) {
      tick(seconds === 30 ? 27_200 : 30_000);
      read().flush(replay(seconds));
      if (seconds === 120) catalogue().flush(games);
      http.expectNone(() => true);
    }
    state.setVisible([24, 25]);
    tick(400);
    read(24).flush(empty(121, 24));
    tick(400);
    read(25).flush(empty(121, 25));
    state.setVisible([]);
    visibility(true);
    tick(7000);
    http.expectNone(() => true);
    visibility(false);
    read().flush(replay(128));
    tick(5000);
    http.expectNone(() => true);
  }));

  it('reads a returning viewer’s active game first and avoids unrelated offscreen reads', scenario(() => {
    state.setVisible([]);
    catalogue().flush(lineup);
    const second = replay();
    second.gameId = second.replay!.video.gameId = 27;
    read(27).flush(second);
    expect(state.selected()?.channel.gameId).toBe(27);
    tick(1000);
    http.expectNone(() => true);
    state.select(18);
    read().flush(live(1));
    expect(state.media()?.kind).toBe('live');
  }, undefined, '27'));

  it('does not refresh successful rows or the catalogue when only one guide hit its quota', scenario(() => {
    catalogue().flush(lineup);
    read().flush(replay());
    tick(400);
    read(27).flush(null, { ...limited, headers: { 'Retry-After': '18' } });
    const identity = state.media()?.identity;
    tick(17_999);
    http.expectNone(() => true);
    tick(1);
    read(27).flush(empty(19, 27));
    expect(state.media()?.identity).toBe(identity);
    expect(state.limited()).toBeFalse();
    http.expectNone(() => true);
  }));

  it('honors readable 503 delays for the catalogue and guide across manual retries', scenario(() => {
    const busy = { ...offline, headers: { 'Retry-After': '20' } };
    catalogue().flush(null, busy);
    tick(5000);
    state.retry();
    tick(14_999);
    http.expectNone(() => true);
    tick(1);
    catalogue().flush(lineup.slice(0, 1));
    read().flush(null, busy);
    tick(6000);
    state.retry(18);
    tick(13_999);
    http.expectNone(() => true);
    tick(1);
    read().flush(replay(40));
    expect(state.media()?.offsetSeconds).toBe(40);
  }));

  it('does not let short returns extend the roster deadline or reuse a player decision', scenario(() => {
    catalogue().flush(lineup.slice(0, 1));
    read().flush(replay());
    for (const second of [50, 100]) {
      visibility(true);
      tick(50_000);
      visibility(false);
      expect(state.media()).toBeNull();
      read().flush(replay(second));
      http.expectNone(() => true);
    }
    tick(19_999);
    http.expectNone(() => true);
    tick(1);
    catalogue().flush(lineup.slice(0, 1));
    visibility(true);
    tick(120_000);
    http.expectNone(() => true);
    visibility(false);
    catalogue().flush(lineup.slice(0, 1));
    read().flush(empty(240));
  }));

  it('does not let a later live game outrank an earlier pending guide', scenario(() => {
    state.setVisible([]);
    catalogue().flush([...lineup, { gameId: 33, name: 'Test Three' }]);
    const first = read();
    tick(400);
    read(27).flush({ ...live(1), gameId: 27 });
    expect(state.selected()).toBeNull();
    first.flush(live(1));
    expect(state.selected()?.channel.gameId).toBe(18);
    tick(3000);
    http.expectNone(() => true);
    state.setVisible([33]);
    read(33).flush(empty(4, 33));
  }));

  it('gives the saved channel first refusal even when another live game resolves sooner', scenario(() => {
    state.setVisible([]);
    catalogue().flush(lineup);
    const returning = read(27);
    tick(400);
    read().flush(live(1));
    expect(state.selected()).toBeNull();
    returning.flush({ ...live(1), gameId: 27 });
    expect(state.selected()?.channel.gameId).toBe(27);
  }, undefined, '27'));

  it('bounds slow discovery without delaying a viewer tune', scenario(() => {
    catalogue().flush([...lineup, { gameId: 33, name: 'Third' }, { gameId: 44, name: 'Fourth' }]);
    const first = read();
    tick(400);
    const second = read(27);
    tick(1600);
    http.expectNone(() => true);
    state.select(44);
    read(44).flush(empty(2, 44));
    first.flush(replay(2));
    tick(400);
    read(33).flush(empty(3, 33));
    second.flush(empty(3, 27));
    expect(state.selected()?.channel.gameId).toBe(44);
  }));

  it('recovers the player quickly without accelerating background 503 retries', scenario(() => {
    catalogue().flush(lineup);
    read().flush(null, offline);
    tick(400);
    read(27).flush(null, offline);
    tick(4600);
    read().flush(replay(5));
    expect(state.media()?.kind).toBe('replay');
    tick(25_399);
    http.expectNone(() => true);
    tick(1);
    read(27).flush(empty(31, 27));
  }));

  it('prioritizes a failed guide on tune and still observes server Retry-After', scenario(() => {
    catalogue().flush(lineup);
    read().flush(replay(0));
    tick(400);
    read(27).flush(null, { ...offline, headers: { 'Retry-After': '7' } });
    tick(2000);
    state.select(27);
    expect(state.media()).toBeNull();
    tick(4999);
    http.expectNone(() => true);
    tick(1);
    read(27).flush(empty(8, 27));
    expect(state.selected()?.status).toBe('ready');
  }));

  it('reconciles several missing guides and weeks with one catalogue read', scenario(() => {
    const missing = { status: 404, statusText: 'Not Found' };
    catalogue().flush(lineup);
    read().flush(null, missing);
    catalogue().flush(lineup);
    tick(400);
    read(27).flush(null, missing);
    state.refreshMissingChannels();
    http.expectNone(() => true);
    state.retry();
    catalogue().flush([]);
  }));
});
