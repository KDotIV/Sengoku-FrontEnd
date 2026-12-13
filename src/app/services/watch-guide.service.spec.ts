import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment-api';
import { readChannelGuide } from './watch-guide-contract';
import { ChannelGuide, LiveStream, ReplaySlot } from './watch-guide.models';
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

describe('Anonymous Watch Guide HTTP reads', () => {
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
    http.expectOne(url + '/18/guide').flush(replay);
    http.expectOne(url + '/27/guide').flush({ ...empty, gameId: 27 });
    service.guide(18).subscribe(data => seen.push(data.kind));
    http.expectOne(url + '/18/guide').flush(empty);
    expect(seen).toEqual(['One', 'One', 'replay', 'replay', '27', 'empty']);
  });

  it('shares a failed read and retains a new retry started in the error callback', () => {
    const url = environment.junesApiUrl + '/api/tv/channels/18/guide';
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
    const request = http.expectOne('https://junes.example.test/api/tv/channels/18/guide');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBeFalse();
    expect(request.request.credentials).toBe('omit');
    expect(request.request.headers.keys()).toEqual([]);
    request.flush(empty);
    expect(received).toEqual(empty);
  });

  it('accepts only the development proxy exception and propagates a disabled channel as 404', () => {
    environment.junesApiUrl = '/junes';
    service.guide(18).subscribe({ next: () => fail(), error: (error: HttpErrorResponse) => expect(error.status).toBe(404) });
    http.expectOne('/junes/api/tv/channels/18/guide').flush(null, { status: 404, statusText: 'Not Found' });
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
    http.expectOne('/junes/api/tv/channels/33945/guide').flush(empty);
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
