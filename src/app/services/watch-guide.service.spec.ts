import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment-api';
import { readChannelGuide, validateCorrections } from './watch-guide-contract';
import { ChannelGuide, GuideCorrection, LiveStream, ReplaySlot } from './watch-guide.models';
import { WatchGuideService } from './watch-guide.service';
import { weekFixture } from './watch-week.fixture';

const empty: ChannelGuide = {
  gameId: 18, version: 0, publishedAt: null, startsAt: null, endsAt: null, reservations: [], slots: [],
  serverTime: '2026-12-12T18:05:00.123456+00:00', kind: 'empty', live: [],
  replay: null, offsetSeconds: null, nextTransitionAt: null
};
const slot: ReplaySlot = {
  startsAt: '2026-12-12T18:00:00Z', endsAt: '2026-12-12T18:30:00Z',
  video: {
    gameId: 18, tournamentId: 900001, provider: 'twitch', videoId: '9000000001', broadcasterId: '900000002',
    durationSeconds: 1800, verifiedAt: '2026-12-12T17:50:00Z', validUntil: '2026-12-12T20:00:00Z',
    available: true, title: 'Synthetic Invitational Finals'
  }
};
const block = { startsAt: slot.endsAt, endsAt: '2026-12-12T19:00:00Z' };
const replay: ChannelGuide = {
  ...empty, version: 3, publishedAt: '2026-12-12T17:55:00Z', startsAt: slot.startsAt, endsAt: block.endsAt,
  reservations: [block], slots: [slot], kind: 'replay', replay: structuredClone(slot),
  offsetSeconds: 300, nextTransitionAt: slot.endsAt
};
const stream: LiveStream = {
  provider: 'twitch', key: 'synthetic', sessionId: 'synthetic-1', broadcasterId: null, title: null,
  evidence: 'curated', verifiedAt: '2026-12-12T18:04:59Z', expiresAt: '2026-12-12T18:06:15Z'
};

describe('Anonymous TV_FGC HTTP reads', () => {
  let service: WatchGuideService;
  let http: HttpTestingController;
  const original = { ...environment };
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(WatchGuideService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { Object.assign(environment, original); http.verify(); });

  it('keeps weekly reads off for the development proxy, even when called directly', () => {
    expect(service.weekEnabled).toBeFalse();
    service.week(18).subscribe({ next: () => fail(), error: error => expect(error.message).toContain('disabled') });
    http.expectNone(() => true);
  });

  it('shares the catalogue and each active game separately and discards completed responses', () => {
    const url = environment.junesApiUrl + '/api/tv/channels';
    const seen: string[] = [];
    for (let i = 0; i < 2; i++) {
      service.channels().subscribe(data => seen.push(data[0].name));
      service.guide(18).subscribe(data => seen.push(data.kind));
    }
    service.guide(27).subscribe(data => seen.push(String(data.gameId)));
    http.expectOne(url).flush([{ gameId: 18, name: 'One' }]);
    http.expectOne(url + '/18/guide?missedStart=1&corrections=2').flush(replay);
    http.expectOne(url + '/27/guide?missedStart=1&corrections=2').flush({ ...empty, gameId: 27 });
    service.guide(18).subscribe(data => seen.push(data.kind));
    http.expectOne(url + '/18/guide?missedStart=1&corrections=2').flush(empty);
    expect(seen).toEqual(['One', 'One', 'replay', 'replay', '27', 'empty']);
  });

  it('shares a failed read and retains a new retry started in the error callback', () => {
    const url = environment.junesApiUrl + '/api/tv/channels/18/guide?missedStart=1&corrections=2';
    const result: string[] = [];
    const read = () => service.guide(18).subscribe(data => result.push(data.kind));
    service.guide(18).subscribe({ error: () => read() });
    service.guide(18).subscribe({ error: () => result.push('failed') });
    http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
    read();
    http.expectOne(url).flush(empty);
    expect(result).toEqual(['failed', 'empty', 'empty']);
  });

  it('cancels the public catalogue only after its final observer leaves', () => {
    const url = environment.junesApiUrl + '/api/tv/channels';
    const first = service.channels().subscribe();
    const second = service.channels().subscribe();
    const request = http.expectOne(url);
    first.unsubscribe();
    expect(request.cancelled).toBeFalse();
    second.unsubscribe();
    expect(request.cancelled).toBeTrue();
    service.channels().subscribe();
    http.expectOne(url).flush([]);
  });

  it('uses the public HTTPS guide without a session, credentials, CSRF or a competing live read', () => {
    environment.junesApiUrl = 'https://junes.example.test';
    let received: ChannelGuide | undefined;
    service.guide(18).subscribe(guide => received = guide);
    const request = http.expectOne('https://junes.example.test/api/tv/channels/18/guide?missedStart=1&corrections=2');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBeFalse();
    expect(request.request.credentials).toBe('omit');
    expect(request.request.headers.keys()).toEqual([]);
    const guide = { ...empty, corrections: [] };
    request.flush(guide);
    expect(received).toEqual(guide);
  });

  it('accepts only the development proxy exception and propagates a disabled channel as 404', () => {
    environment.junesApiUrl = '/junes';
    service.guide(18).subscribe({ next: () => fail(), error: (error: HttpErrorResponse) => expect(error.status).toBe(404) });
    http.expectOne('/junes/api/tv/channels/18/guide?missedStart=1&corrections=2').flush(null, { status: 404, statusText: 'Not Found' });
    environment.production = true;
    service.channels().subscribe({ next: () => fail(), error: error => expect(error.message).toContain('Junes API address') });
    http.expectNone(() => true);
  });

  it('rejects unsafe IDs before sending requests and rejects a mismatched response', () => {
    for (const gameId of [NaN, 0, -1, 2.5, 2147483648]) {
      service.guide(gameId).subscribe({ next: () => fail(), error: error => expect(error.message).toContain('valid Junes channel') });
    }
    http.expectNone(() => true);
    service.guide(33945).subscribe({ next: () => fail(), error: error => expect(error.message).toContain('invalid') });
    http.expectOne('/junes/api/tv/channels/33945/guide?missedStart=1&corrections=2').flush(empty);
  });
});

describe('Weekly schedule reads in enabled builds', () => {
  let service: WatchGuideService;
  let http: HttpTestingController;
  const original = environment.watchWeekEnabled;
  const url = environment.junesApiUrl + '/api/tv/channels/18/schedule';
  beforeEach(() => {
    environment.watchWeekEnabled = true;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(WatchGuideService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { environment.watchWeekEnabled = original; http.verify(); });

  it('shares overlapping anonymous reads and fetches a fresh snapshot after completion', () => {
    expect(service.weekEnabled).toBeTrue();
    const revisions: number[] = [];
    const read = () => service.week(18).subscribe(week => revisions.push(week.scheduleRevision));
    read();
    read();
    const request = http.expectOne({ method: 'GET', url });
    expect(request.request.withCredentials).toBeFalse();
    expect(request.request.credentials).toBe('omit');
    expect(request.request.headers.keys()).toEqual([]);
    expect(request.request.timeout).toBe(10_000);
    request.flush(weekFixture);
    read();
    const revision = weekFixture.scheduleRevision;
    http.expectOne(url).flush({ ...weekFixture, scheduleRevision: revision + 1 });
    expect(revisions).toEqual([revision, revision, revision + 1]);
  });

  it('rejects unsafe IDs before sending and validates the requested game on receipt', () => {
    service.week(-1).subscribe({ next: () => fail(), error: error => expect(error.message).toContain('valid Junes channel') });
    http.expectNone(() => true);
    service.week(18).subscribe({ next: () => fail(), error: error => expect(error).toBeInstanceOf(Error) });
    http.expectOne(url).flush({ ...weekFixture, gameId: 27 });
  });

  it('shares Retry-After with guide and catalogue reads in both directions', () => {
    const clock = spyOn(performance, 'now').and.returnValue(100);
    const statuses: number[] = [];
    const error = (response: HttpErrorResponse) => statuses.push(response.status);
    const limited = { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '2' } };
    service.week(18).subscribe({ error });
    http.expectOne(url).flush(null, limited);
    clock.and.returnValue(2099);
    service.guide(18).subscribe({ error });
    service.channels().subscribe({ error });
    http.expectNone(() => true);
    clock.and.returnValue(2100);
    service.channels().subscribe({ error });
    http.expectOne(environment.junesApiUrl + '/api/tv/channels').flush(null, limited);
    service.week(18).subscribe({ error });
    http.expectNone(() => true);
    expect(statuses).toEqual([429, 429, 429, 429, 429]);
    clock.and.returnValue(4100);
    service.week(18).subscribe();
    http.expectOne(url).flush(weekFixture);
  });
});

describe('Public channel guide responses', () => {
  function invalid(value: unknown): void {
    expect(() => readChannelGuide(value, 18)).toThrowError(/invalid/);
  }

  const interval = { startsAt: '2026-12-12T18:04:00Z', endsAt: '2026-12-12T18:10:00Z' };
  const liveWindow = {
    ...interval, kind: 'plannedLive' as const, title: 'Winter Invitational',
    airingId: '00000001-0001-4000-8000-000000000001', programId: '00000001-0002-4000-8000-000000000002'
  };
  const reserved = {
    ...empty, ...interval, liveWindow, reservations: [interval], kind: 'reserved' as const,
    nextTransitionAt: interval.endsAt
  };
  const ownedLive = { ...reserved, kind: 'live' as const, live: [stream], nextTransitionAt: stream.expiresAt };

  describe('operator corrections', () => {
    const edit: GuideCorrection = {
      gameId: 18, airingId: liveWindow.airingId, programId: liveWindow.programId, version: 7,
      originalStartsAt: interval.startsAt, originalEndsAt: '2026-12-12T18:09:59.9999999Z', ...interval
    };

    it('accepts legacy responses and preserves the complete public batch independently of the guide version', () => {
      expect(readChannelGuide(empty, 18).corrections).toBeUndefined();
      expect(readChannelGuide({ ...empty, corrections: [] }, 18).corrections).toEqual([]);
      const move = {
        ...edit, airingId: '00000003-0001-4000-8000-000000000003',
        originalStartsAt: edit.originalEndsAt, originalEndsAt: '2026-12-12T18:20:00Z',
        startsAt: edit.endsAt, endsAt: '2026-12-12T18:20:00.0000001+00:00'
      };
      const corrections = [edit, move];
      const guide = readChannelGuide({ ...ownedLive, corrections }, 18);
      expect(guide.version).toBe(0);
      expect(guide.corrections).toEqual(corrections);
      expect(guide.live).toEqual([stream]);
      expect(readChannelGuide({ ...empty, corrections: [move] }, 18).kind).toBe('empty');
    });

    it('rejects malformed, private, cross-game, oversized and imprecise batches before selecting media', () => {
      for (const corrections of [null, false, {}, [null], Array(65).fill(edit)]) invalid({ ...ownedLive, corrections });
      for (const change of [
        { gameId: 27 }, { gameId: '18' }, { version: 0 }, { version: 1.5 }, { version: Number.MAX_SAFE_INTEGER + 1 },
        { airingId: 'bad' }, { programId: '00000000-0000-0000-0000-000000000000' }, { reason: 'private' },
        { originalStartsAt: undefined }, { startsAt: '2026-02-30T18:04:00Z' }, { endsAt: '2026-12-12T18:10:00' },
        { startsAt: '2026-12-12T18:04:00.12345678Z' }, { endsAt: '2026-12-12T19:10:00+01:00' },
        { originalEndsAt: edit.originalStartsAt }, { endsAt: edit.startsAt },
        { endsAt: '2026-12-13T18:04:00.0000001Z' }, { originalEndsAt: '2026-12-12T18:10:00.0000000+00:00' }
      ]) {
        const corrections = [{ ...edit, ...change }];
        expect(() => validateCorrections(corrections, 18)).toThrowError(/invalid/);
        invalid({ ...ownedLive, corrections });
      }
    });

    it('requires exact reservation and playback boundaries even within a millisecond', () => {
      const endsAt = '2026-12-12T18:10:00.0000001Z';
      for (const change of [
        { endsAt }, { liveWindow: { ...liveWindow, endsAt } }, { reservations: [{ ...interval, endsAt }] },
        { nextTransitionAt: endsAt }, { serverTime: '2026-12-12T18:05:00.12345678Z' }
      ]) invalid({ ...reserved, corrections: [edit], ...change });
      invalid({ ...ownedLive, nextTransitionAt: '2026-12-12T18:06:15.0000001Z' });
      invalid({ ...replay, nextTransitionAt: '2026-12-12T18:30:00.0000001Z' });
      const clipped = { ...slot, sourceStartsAt: '2026-12-12T18:00:00.0000001Z' };
      invalid({ ...replay, slots: [clipped], replay: clipped });
      const late = { ...slot, startsAt: clipped.sourceStartsAt, sourceStartsAt: slot.startsAt };
      invalid({ ...replay, serverTime: slot.startsAt, slots: [late], replay: late, offsetSeconds: 0 });
    });

    it('allows only empty or protected standby during an operator halt', () => {
      expect(readChannelGuide({ ...empty, operatorHalted: true, corrections: [] }, 18).kind).toBe('empty');
      const held: ChannelGuide = {
        ...reserved, serverTime: '2026-12-12T18:09:20Z', operatorHalted: true, corrections: [edit],
        missedStart: { airingId: edit.airingId, revision: 2, since: '2026-12-12T18:09:00Z', selection: 'standby' }
      };
      expect(readChannelGuide(held, 18).missedStart).toEqual(held.missedStart);
      invalid({ ...held, missedStart: { ...held.missedStart, selection: 'backup-live' } });
      invalid({ ...ownedLive, operatorHalted: true });
      invalid({ ...replay, operatorHalted: true });
      invalid({ ...replay, operatorHalted: true, serverTime: replay.publishedAt, kind: 'empty',
        reservations: [], replay: null, offsetSeconds: null, nextTransitionAt: slot.startsAt });
      invalid({ ...empty, operatorHalted: 'false' });
      invalid({ ...empty, operatorHalted: null });
    });
  });

  describe('missed starts', () => {
    const since = '2026-12-12T18:09:00Z';
    const serverTime = '2026-12-12T18:09:20.123456Z';
    const decision = { airingId: liveWindow.airingId, since, revision: 1, selection: 'backup-replay' } as const;
    const fragment = { ...slot, sourceStartsAt: slot.startsAt, startsAt: since, endsAt: liveWindow.endsAt };
    const backup: ChannelGuide = {
      ...replay, liveWindow, serverTime, missedStart: decision, slots: [fragment], replay: structuredClone(fragment),
      reservations: [], offsetSeconds: 560, startsAt: since, endsAt: fragment.endsAt, nextTransitionAt: fragment.endsAt
    };
    const alternate = {
      ...stream, key: 'alternate', broadcasterId: '900000004', title: 'Other finals',
      verifiedAt: since, expiresAt: '2026-12-12T18:09:45Z'
    };
    const backupLive: ChannelGuide = {
      ...ownedLive, live: [alternate], serverTime, nextTransitionAt: alternate.expiresAt,
      missedStart: { ...decision, revision: 2, selection: 'backup-live' }
    };

    it('requires the sole current recording fragment at grace and preserves its original clock', () => {
      expect(readChannelGuide({ ...backup, serverTime: since, offsetSeconds: 540 }, 18).liveWindow).toEqual(liveWindow);
      expect(readChannelGuide(backup, 18).replay?.sourceStartsAt).toBe(slot.startsAt);
      const later = {
        ...fragment, startsAt: serverTime, sourceStartsAt: serverTime, endsAt: '2026-12-12T18:09:50.123456Z',
        video: { ...slot.video, durationSeconds: 30 }
      };
      const brief = { ...backup, slots: [later], replay: later, offsetSeconds: 0, startsAt: later.startsAt,
        endsAt: later.endsAt, nextTransitionAt: later.endsAt };
      expect(readChannelGuide(brief, 18).offsetSeconds).toBe(0);
      // A microsecond before the next full second still belongs to the preceding offset.
      const almost = { ...brief, serverTime: '2026-12-12T18:09:21.123455Z' };
      expect(readChannelGuide(almost, 18).offsetSeconds).toBe(0);
      invalid({ ...almost, offsetSeconds: 1 });
      invalid({ ...brief, nextTransitionAt: interval.endsAt });
      invalid({ ...brief, serverTime: later.endsAt });
    });

    it('rejects a missing or unrelated lock, premature permission and invalid revisions', () => {
      for (const change of [
        { liveWindow: null }, { missedStart: null }, { missedStart: undefined },
        { liveWindow: { ...liveWindow, startsAt: '2026-12-12T18:04:00.0000001Z' } },
        { liveWindow: { ...liveWindow, startsAt: '2026-12-12T18:09:45Z' } }
      ]) invalid({ ...backup, ...change });
      for (const change of [
        { airingId: liveWindow.programId }, { since: '2026-12-12T18:08:59.999999Z' },
        { since: '2026-12-12T18:09:20.123457Z' }, { since: '2026-12-12T18:09:00' },
        { revision: 0 }, { revision: 2 }, { revision: 3 }, { revision: 4 }, { revision: '1' },
        { selection: 'standby' }, { selection: 'original' }, { selection: 'backup-live' },
        { live: [alternate] }
      ]) invalid({ ...backup, missedStart: { ...decision, ...change } });
      invalid({ ...replay, missedStart: decision });
      invalid({ ...empty, serverTime, missedStart: { ...decision, selection: 'standby' } });
    });

    it('rejects extra media, fabricated fragment boundaries, stale evidence and incorrect offsets', () => {
      for (const change of [
        { live: [alternate] }, { slots: [] }, { slots: [fragment, fragment] }, { reservations: [interval] },
        { replay: null }, { offsetSeconds: 20 }, { nextTransitionAt: slot.endsAt }, { startsAt: interval.startsAt },
        { endsAt: slot.endsAt }, { version: 0 }, { publishedAt: null }, { publishedAt: fragment.endsAt },
        { replay: { ...fragment, video: { ...slot.video, videoId: '7654' } } }
      ]) invalid({ ...backup, ...change });
      for (const change of [
        { sourceStartsAt: null }, { startsAt: interval.startsAt }, { startsAt: '2026-12-12T18:09:01Z' },
        { endsAt: '2026-12-12T18:09:59Z' }, { endsAt: slot.endsAt }, { video: { ...slot.video, gameId: 49783 } },
        { video: { ...slot.video, validUntil: interval.endsAt } }
      ]) {
        const bad = { ...fragment, ...change };
        invalid({ ...backup, startsAt: bad.startsAt, endsAt: bad.endsAt, nextTransitionAt: bad.endsAt,
          slots: [bad], replay: bad });
      }
    });

    it('allows protected standby at any revision, a verified live backup and late original', () => {
      for (const revision of [1, 2, 3]) {
        const standby = { ...reserved, serverTime, missedStart: { ...decision, revision, selection: 'standby' } };
        expect(readChannelGuide(standby, 18).kind).toBe('reserved');
        invalid({ ...standby, live: [alternate] });
        invalid({ ...standby, missedStart: { ...decision, revision } });
      }
      expect(readChannelGuide(backupLive, 18).live[0]).toEqual(alternate);
      const original: LiveStream = { ...alternate, provider: 'youtube', key: 'synthetic_2', sessionId: 'synthetic_2',
        broadcasterId: 'UC' + 'A'.repeat(22), evidence: 'startgg-active-set', expiresAt: '2026-12-12T18:12:00Z' };
      const reclaimed = { ...backupLive, live: [original], nextTransitionAt: liveWindow.endsAt,
        missedStart: { ...decision, revision: 3, selection: 'original' } };
      expect(readChannelGuide(reclaimed, 18).live[0]).toEqual(original);
      invalid({ ...reclaimed, nextTransitionAt: original.expiresAt });
    });

    it('requires the correct live role, a verified account, and a single unexpired proof', () => {
      for (const change of [
        { revision: 1 }, { selection: 'original' }, { selection: 'standby' }, { revision: 3 }, { selection: 'live' }
      ]) invalid({ ...backupLive, missedStart: { ...backupLive.missedStart, ...change } });
      for (const change of [
        { broadcasterId: null }, { evidence: 'unknown' }, { verifiedAt: '2026-12-12T18:09:20.123457Z' },
        { verifiedAt: '2026-12-12T18:06:44Z' }, { expiresAt: serverTime }
      ]) invalid({ ...backupLive, live: [{ ...alternate, ...change }] });
      invalid({ ...backupLive, live: [] });
      invalid({ ...backupLive, live: [alternate, stream] });
      invalid({ ...backupLive, slots: [fragment] });
      invalid({ ...backupLive, reservations: [] });
      invalid({ ...backupLive, replay: fragment, offsetSeconds: 560 });
    });
  });

  it('accepts exclusive ownership from the start, with or without a live session and no replay publication', () => {
    expect(readChannelGuide({ ...reserved, serverTime: interval.startsAt }, 18).kind).toBe('reserved');
    expect(readChannelGuide(ownedLive, 18).live).toEqual([stream]);
    const longSession = { ...stream, expiresAt: '2026-12-12T18:12:00Z' };
    const capped = { ...ownedLive, live: [longSession], nextTransitionAt: interval.endsAt };
    expect(readChannelGuide(capped, 18).nextTransitionAt).toBe(interval.endsAt);
    invalid({ ...capped, nextTransitionAt: longSession.expiresAt });
    invalid({ ...ownedLive, nextTransitionAt: interval.endsAt });
    invalid({ ...reserved, serverTime: interval.endsAt, nextTransitionAt: null });
  });

  it('rejects malformed owners, competing selections and replay data inside an owned interval', () => {
    for (const change of [
      { kind: 'replay' }, { airingId: '' }, { programId: 'bad' }, { title: ' ' },
      { startsAt: '2026-12-12T18:04:00' }, { endsAt: '2026-12-12T19:10:00+01:00' },
      { startsAt: interval.endsAt }, { endsAt: interval.startsAt }
    ]) invalid({ ...reserved, liveWindow: { ...liveWindow, ...change } });
    for (const change of [
      { kind: 'empty' }, { kind: 'live' }, { live: [stream] }, { offsetSeconds: 0 }, { replay: slot },
      { startsAt: slot.startsAt }, { endsAt: slot.endsAt }, { reservations: [] },
      { reservations: [{ ...interval, endsAt: stream.expiresAt }] }, { reservations: [interval, block] },
      { slots: [slot] }, { nextTransitionAt: stream.expiresAt }, { nextTransitionAt: null }
    ]) invalid({ ...reserved, ...change });
    invalid({ ...ownedLive, live: [stream, { ...stream, key: 'other', sessionId: 'synthetic-2' }] });
    invalid({ ...ownedLive, serverTime: stream.expiresAt, nextTransitionAt: interval.endsAt });
    invalid({ ...replay, liveWindow });
    invalid({ ...empty, liveWindow: { ...liveWindow, endsAt: interval.startsAt } });
  });

  it('caps the next selection check at the upcoming live start without tuning early', () => {
    const upcoming = { ...liveWindow, startsAt: '2026-12-12T18:06:00Z' };
    const pending = { ...empty, liveWindow: upcoming, nextTransitionAt: upcoming.startsAt };
    expect(readChannelGuide(pending, 18).kind).toBe('empty');
    expect(readChannelGuide({ ...pending, kind: 'live', live: [stream] }, 18).kind).toBe('live');
    const brief = { ...stream, expiresAt: '2026-12-12T18:05:45Z' };
    expect(readChannelGuide({ ...pending, kind: 'live', live: [brief], nextTransitionAt: brief.expiresAt }, 18)
      .nextTransitionAt).toBe(brief.expiresAt);
    invalid({ ...pending, kind: 'live', live: [brief] });
    invalid({ ...pending, liveWindow: { ...upcoming, programId: 'invalid' } });
    invalid({ ...pending, nextTransitionAt: null });
    invalid({ ...pending, kind: 'live', live: [stream], nextTransitionAt: stream.expiresAt });
    const clipped = { ...slot, sourceStartsAt: slot.startsAt, endsAt: upcoming.startsAt };
    const before = { ...replay, liveWindow: upcoming, slots: [clipped], replay: clipped,
      nextTransitionAt: upcoming.startsAt };
    expect(readChannelGuide(before, 18).offsetSeconds).toBe(300);
    invalid({ ...before, nextTransitionAt: slot.endsAt });
  });

  it('uses the source clock for a clipped replay on rejoin, including the exact owner end', () => {
    const clipped = { ...slot, startsAt: interval.endsAt, sourceStartsAt: slot.startsAt };
    const rejoin = { ...replay, liveWindow: null, slots: [clipped], replay: clipped,
      serverTime: interval.endsAt, offsetSeconds: 600 };
    expect(readChannelGuide(rejoin, 18).offsetSeconds).toBe(600);
    expect(readChannelGuide({ ...rejoin, serverTime: '2026-12-12T18:11:01.999Z', offsetSeconds: 661 }, 18)
      .offsetSeconds).toBe(661);
    invalid({ ...rejoin, offsetSeconds: 0 });
    invalid({ ...rejoin, replay: { ...clipped, sourceStartsAt: interval.endsAt } });
    invalid({ ...rejoin, replay: { ...clipped, sourceStartsAt: null } });
    const full = { ...slot, sourceStartsAt: null };
    expect(readChannelGuide({ ...replay, liveWindow: null, slots: [full], replay: full }, 18).kind).toBe('replay');
  });

  it('rejects invalid source bounds and requires eligibility through the original recording end', () => {
    const clipped = { ...slot, sourceStartsAt: slot.startsAt, endsAt: interval.endsAt };
    for (const change of [
      { sourceStartsAt: null }, { sourceStartsAt: '2026-12-12T18:00:01Z' },
      { sourceStartsAt: '2026-12-12T18:00:00' }, { sourceStartsAt: 'bad' },
      { video: { ...slot.video, durationSeconds: 599 } },
      { video: { ...slot.video, validUntil: '2026-12-12T18:29:59Z' } }
    ]) {
      const bad = { ...clipped, ...change };
      invalid({ ...replay, slots: [bad], replay: bad, nextTransitionAt: clipped.endsAt });
    }
  });

  it('keeps zero offsets, supports both providers and accepts the exact transition to reserved', () => {
    const youtube: ReplaySlot = { ...slot, video: {
      ...slot.video, provider: 'youtube', videoId: 'synthetic_2', broadcasterId: 'UC' + 'A'.repeat(22)
    } };
    expect(readChannelGuide({ ...replay, serverTime: slot.startsAt, offsetSeconds: 0 }, 18).offsetSeconds).toBe(0);
    expect(readChannelGuide({ ...replay, slots: [youtube], replay: youtube }, 18).offsetSeconds).toBe(300);
    expect(readChannelGuide({
      ...replay, serverTime: slot.endsAt, kind: 'reserved', replay: null, offsetSeconds: null, nextTransitionAt: block.endsAt
    }, 18).kind).toBe('reserved');
    invalid({ ...replay, serverTime: slot.endsAt });
  });

  it('allows withdrawal at equal version, future slots and a pruned plan retaining its version', () => {
    const withdrawn = { ...replay, kind: 'empty', slots: [], replay: null, offsetSeconds: null };
    expect(readChannelGuide(withdrawn, 18).kind).toBe('empty');
    expect(readChannelGuide({
      ...withdrawn, serverTime: replay.publishedAt, slots: [slot], nextTransitionAt: slot.startsAt
    }, 18).slots).toEqual([slot]);
    expect(readChannelGuide({ ...empty, version: 3 }, 18).version).toBe(3);
    invalid({ ...replay, slots: [] });
  });

  it('accepts eligible live coverage over scheduled programming and enforces the earliest expiry', () => {
    const youtube: LiveStream = { ...stream, provider: 'youtube', key: 'synthetic_2', sessionId: 'synthetic_2',
      expiresAt: '2026-12-12T18:05:30Z' };
    const live = { ...replay, kind: 'live', live: [stream, youtube], replay: null, offsetSeconds: null,
      nextTransitionAt: youtube.expiresAt };
    expect(readChannelGuide(live, 18).live).toEqual(live.live);
    invalid({ ...live, nextTransitionAt: stream.expiresAt });
    invalid({ ...live, live: [] });
    invalid({ ...live, live: [youtube, youtube] });
    invalid({ ...live, replay: slot });
    invalid({ ...live, serverTime: youtube.expiresAt });
    for (const item of [{ ...youtube, sessionId: 'different_2' }, { ...youtube, key: '../escape' },
      { ...stream, key: 'https://invalid.example' }, { ...stream, verifiedAt: stream.expiresAt }]) {
      invalid({ ...live, live: [item], nextTransitionAt: item.expiresAt });
    }
  });

  it('keeps tournament discovery references out of playback identities', () => {
    for (const provider of ['tonamel', 'taiyoro', 'challonge', 'soop']) {
      invalid({ ...ownedLive, live: [{ ...stream, provider }] });
      const recording = { ...slot, video: { ...slot.video, provider } };
      invalid({ ...replay, slots: [recording], replay: recording });
    }
    const lead = { ...slot, video: { ...slot.video, tournamentId: 'review:jp-a' } };
    invalid({ ...replay, slots: [lead], replay: lead });
  });

  it('preserves native program titles without relaxing the shorter recording title limit', () => {
    const title = '日韓交流戦'.repeat(40);
    const window = { ...liveWindow, title };
    expect(readChannelGuide({ ...reserved, liveWindow: window }, 18).liveWindow?.title).toBe(title);
    const recording = { ...slot, video: { ...slot.video, title: '한일교류'.repeat(40) } };
    const airing = { ...replay, slots: [recording], replay: recording };
    expect(readChannelGuide(airing, 18).replay?.video.title).toBe(recording.video.title);
    recording.video.title += '전';
    invalid(airing);
  });

  it('rejects malformed, expired, conflicting and cross-game schedules', () => {
    for (const change of [
      { kind: 'unknown' }, { kind: 'empty' }, { offsetSeconds: null }, { offsetSeconds: 0 },
      { reservations: [slot] }, { slots: [slot, slot] }, { endsAt: replay.serverTime },
      { live: [stream] }, { reservations: Array(101).fill(block) }, { version: 0 },
      { serverTime: '2026-02-30T18:05:00Z' }, { nextTransitionAt: null }, { publishedAt: null },
      { replay: { ...slot, video: 'invalid' } }, { replay: { ...slot, video: { ...slot.video, videoId: '234' } } }
    ]) invalid({ ...replay, ...change });
    for (const change of [
      { available: false }, { gameId: 33945 }, { durationSeconds: 1300 }, { title: '' }, { provider: 'other' },
      { videoId: '12?evil' }, { videoId: 123 }, { validUntil: replay.serverTime }, { verifiedAt: replay.serverTime }
    ]) {
      const badSlot = { ...slot, video: { ...slot.video, ...change } };
      invalid({ ...replay, slots: [badSlot], replay: badSlot });
    }
  });
});
