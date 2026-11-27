import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LeagueService } from './league.service';
import { environment } from '../../environments/environment-api';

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
  it('loads direct links by league ID and preserves offsets and lastUpdate', () => {
    leagues.getLeagueById(71).subscribe(league => {
      expect(league?.startDate?.toISOString()).toBe('2026-11-27T15:00:00.000Z');
      expect(league?.lastUpdated?.toISOString()).toBe('2026-11-27T16:00:00.000Z');
    });
    const req = http.expectOne(r => r.url === url + '/leagues/GetLeaguesByLeagueIds');
    expect(req.request.params.get('leagueIds')).toBe('71');
    req.flush([{ leagueId: 71, startDate: '2026-11-27T10:00:00-05:00', lastUpdate: '2026-11-27T16:00:00Z' }]);
  });
});
