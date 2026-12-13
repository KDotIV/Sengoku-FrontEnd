import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { environment } from '../../../environments/environment-api';
import { ChannelGuide, LiveStream, ReplaySlot } from '../../services/watch-guide.models';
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

describe('Connected Watch Guide state', () => {
  let state: WatchGuideState;
  let http: HttpTestingController;
  let hidden: boolean;
  const url = environment.junesApiUrl + '/api/tv/channels';
  const catalogue = () => http.expectOne(url);
  const read = (gameId = 18) => http.expectOne(url + '/' + gameId + '/guide');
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
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), WatchGuideState,
        { provide: WatchGuideWindow, useValue: { compact: gameId !== undefined, gameId, initial: {} } }] });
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
    catalogue().flush(lineup);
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
    catalogue().flush(lineup.slice(0, 1));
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
    catalogue().flush(games);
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
});
