import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LeagueService } from './league.service';
import { environment } from '../../environments/environment-api';
import { LeagueStandingsDto } from './league.models';

describe('League membership HTTP contract', () => {
  let leagues: LeagueService, http: HttpTestingController;
  const url = environment.apiUrl;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    leagues = TestBed.inject(LeagueService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('shares game labels with finder/feed screens and retains unknown IDs in the fallback', () => {
    leagues.queryTournamentsByLeague([71]).subscribe(events => {
      expect(events.map(event => event.gameName)).toEqual(['Tekken 7', 'Tekken Tag Tournament 2', 'MARVEL Tōkon: Fighting Souls', 'Game 999']);
    });
    http.expectOne(r => r.url.endsWith('/GetLeagueTournamentSchedule')).flush([17, 4985, 107706, 999].map(gameId => ({ gameId })));
  });
  it('registers using session and CSRF without submitting a player identity or retrying', () => {
    leagues.register(71).subscribe({ error: () => {} });
    http.expectOne(url + '/user/Csrf').flush({ requestToken: 'csrf' });
    const req = http.expectOne(url + '/leagues/71/registration');
    expect(req.request.method).toBe('POST'); expect(req.request.withCredentials).toBeTrue();
    expect(req.request.headers.get('X-CSRF-TOKEN')).toBe('csrf'); expect(req.request.body).toEqual({});
    req.flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectNone(url + '/leagues/71/registration');
  });
  it('reconciles membership with a credentialed read', () => {
    leagues.registration(71).subscribe();
    const req = http.expectOne(url + '/leagues/71/registration');
    expect(req.request.method).toBe('GET'); expect(req.request.withCredentials).toBeTrue();
    req.flush({ leagueId: 71, playerId: 42, registered: true });
  });
  it('loads direct links by league ID and keeps calendar dates separate from lastUpdate instants', () => {
    leagues.getLeagueById(71).subscribe(league => {
      expect(league?.startDate).toBe('2026-11-27');
      expect(league?.lastUpdated?.toISOString()).toBe('2026-11-27T16:00:00.000Z');
    });
    const req = http.expectOne(r => r.url === url + '/leagues/GetLeaguesByLeagueIds');
    expect(req.request.params.get('leagueIds')).toBe('71');
    req.flush([{ leagueId: 71, startDate: '2026-11-27T10:00:00-05:00', lastUpdate: '2026-11-27T16:00:00Z' }]);
  });
  it('maps schedule wire names, nulls, safe links and actual instants, sorting unknown times last', () => {
    leagues.queryTournamentsByLeague([71, 72]).subscribe(events => {
      expect(events.map(event => event.tournamentLinkId)).toEqual([3, 2, 1]);
      expect(events[0].startTime?.toISOString()).toBe('2026-11-28T02:00:00.000Z');
      expect(events[0].eventUrl).toBe('https://www.start.gg/tournament/local/event/strive');
      expect(events[0].viewershipUrls).toEqual(['https://twitch.tv/example']);
      expect(events[0].entrantsNum).toBe(0);
      expect(events[1].startTime?.toISOString()).toBe('2026-11-29T02:00:00.000Z');
      expect(events[2].startTime).toBeNull(); expect(events[2].lastUpdated).toBeNull();
      expect(events[2].isPast).toBeFalse(); expect(events[2].eventUrl).toBeNull();
      expect(events[2].playerIds).toEqual([]); expect(events[2].viewershipUrls).toEqual([]);
      expect(events[2].entrantsNum).toBeNull();
    });
    const req = http.expectOne(r => r.url.endsWith('/GetLeagueTournamentSchedule'));
    expect(req.request.params.getAll('leagueIds')).toEqual(['71', '72']);
    req.flush([
      { tournamentLinkId: 1, startTime: null, lastUpdated: '0001-01-01T00:00:00', urlSlug: '//evil.test', playerIds: null, viewershipUrls: null },
      { tournamentLinkId: 2, startTime: '2026-11-29T02:00:00', urlSlug: null },
      { tournamentLinkId: 3, startTime: '2026-11-27T21:00:00-05:00', urlSlug: 'tournament/local/event/strive', entrantsNum: 0, viewershipUrls: ['https://twitch.tv/example'] }
    ]);
  });
  it('reads ranking scoreChange/urlSlug, keeps zero changes, and sends the best-result limit', () => {
    leagues.queryPlayerRankings([71], 4).subscribe(rows => {
      expect(rows[0].scoreChange).toBe(0); expect(rows[0].urlSlug).toBe('tournament/local/event/strive');
      expect(rows[0].lastUpdated).toBeNull(); expect(rows[1].scoreChange).toBeNull();
    });
    const req = http.expectOne(r => r.url.endsWith('/GetLeaderboardResultsByLeagueId'));
    expect(req.request.params.get('topN')).toBe('4');
    req.flush([{ scoreChange: 0, urlSlug: 'tournament/local/event/strive', lastUpdated: null }, { scoreChange: null }]);
  });
  it('rejects a malformed collection instead of showing an empty state', () => {
    let failed = false;
    leagues.queryAvailableLeagues().subscribe({ next: () => fail('Unexpected success'), error: () => failed = true });
    http.expectOne(r => r.url.endsWith('/GetAvailableLeagues')).flush({ response: 'not a collection' });
    expect(failed).toBeTrue();
  });
  it('reads public published standings without topN, credentials, CSRF or legacy result reads', () => {
    const publication: LeagueStandingsDto = { leagueId: 71, revision: 1, calculatedAt: '2026-12-06T21:00:00Z', freshness: 'current',
      isBaseline: true, policy: { version: 'best-results-v1', resultsPerPlayerPerGame: 3, ranking: 'competition' }, games: [], leagueTotals: [] };
    leagues.getStandings(71).subscribe(result => {
      expect(result.revision).toBe(1); expect(result.isBaseline).toBeTrue(); expect(result.games).toEqual([]);
      expect(result.calculatedAt?.toISOString()).toBe('2026-12-06T21:00:00.000Z');
    });
    const req = http.expectOne(url + '/leagues/71/standings');
    expect(req.request.method).toBe('GET'); expect(req.request.params.keys()).toEqual([]);
    expect(req.request.withCredentials).toBeFalse(); expect(req.request.headers.has('X-CSRF-TOKEN')).toBeFalse();
    req.flush(publication);
    http.expectNone(r => r.url.endsWith('/GetLeaderboardResultsByLeagueId') || r.url.endsWith('/user/Csrf'));
  });
  it('surfaces standings HTTP failures without retry, writes or legacy fallback', () => {
    for (const status of [400, 404, 429, 503]) {
      let observedStatus = 0;
      leagues.getStandings(71).subscribe({ next: () => fail('Unexpected successful standings'), error: error => observedStatus = error.status });
      http.expectOne(url + '/leagues/71/standings').flush(null, { status, statusText: 'Failed read' });
      expect(observedStatus).toBe(status);
      http.expectNone(() => true);
    }
  });
  it('surfaces malformed standings instead of substituting empty or legacy results', () => {
    let failed = false;
    leagues.getStandings(71).subscribe({ next: () => fail('Unexpected successful standings'), error: () => failed = true });
    http.expectOne(url + '/leagues/71/standings').flush({ leagueId: 71, games: [] });
    expect(failed).toBeTrue(); http.expectNone(() => true);
  });
  it('cancels an outstanding standings HTTP read when its subscriber leaves', () => {
    const subscription = leagues.getStandings(71).subscribe();
    const req = http.expectOne(url + '/leagues/71/standings');
    subscription.unsubscribe(); expect(req.cancelled).toBeTrue();
  });
  it('rejects invalid single-league IDs without issuing an HTTP request', () => {
    for (const id of [0, -1, 1.5, NaN, Infinity, 2147483648]) {
      let failed = false;
      leagues.getStandings(id).subscribe({ next: () => fail('Unexpected success'), error: () => failed = true });
      expect(failed).toBeTrue();
    }
    http.expectNone(() => true);
  });
});
