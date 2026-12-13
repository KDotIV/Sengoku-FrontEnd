import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { BracketRunnerComponent } from './bracket-runner.component';
import { UserService } from '../../services/user.service';
import { testCompletedSnapshot, testEventSlug, testSnapshot, testWatch, testWatchId } from '../../services/bracket-snapshot.test-data';
import { BracketWatchResult } from '../../services/bracket-snapshot.models';
import { environment } from '../../../environments/environment-api';

describe('BracketRunner snapshot acceptance', () => {
  let fixture: ComponentFixture<BracketRunnerComponent>;
  let http: HttpTestingController;
  let users: UserService;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const api = `${environment.apiUrl}/players/BracketRunner`;
  const readUrl = api + '/Snapshots/' + testWatchId;
  const owner = { userId: 1, playerId: 999, userName: 'Analyst', isAdmin: false };
  beforeEach(() => {
    params = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({ imports: [BracketRunnerComponent], providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ActivatedRoute, useValue: { paramMap: params } }
    ] });
    http = TestBed.inject(HttpTestingController); users = TestBed.inject(UserService);
    sessionStorage.removeItem('sengoku.snapshot-selections.v1');
  });
  afterEach(() => { fixture?.destroy(); http.verify({ ignoreCancelled: true }); sessionStorage.removeItem('sengoku.snapshot-selections.v1'); });
  function start(result?: BracketWatchResult, anonymous = false): BracketRunnerComponent {
    users.account.set(anonymous ? null : owner); users.ready.set(true);
    if (result) params.next(convertToParamMap({ watchId: testWatchId }));
    fixture = TestBed.createComponent(BracketRunnerComponent); fixture.detectChanges();
    if (result) http.expectOne(readUrl).flush(result);
    fixture.detectChanges(); return fixture.componentInstance;
  }
  function csrf(): void { http.expectOne(environment.apiUrl + '/user/Csrf').flush({ requestToken: 'csrf' }); }

  it('renders completed matches, a three-card carousel, placement and published scores for anonymous viewers', () => {
    const snapshot = testCompletedSnapshot();
    start(testWatch({ snapshot, rounds: [snapshot] }), true);
    const dom: HTMLElement = fixture.nativeElement;
    expect(dom.querySelectorAll('.played-sets li').length).toBe(8);
    expect(dom.querySelectorAll('app-competitor-carousel app-bracket-player-card').length).toBe(3);
    expect(dom.querySelector('.run-record')?.textContent).toContain('7 wins · 1 loss · 8 completed sets');
    expect(dom.querySelector('.final-standing')?.textContent).toMatch(/1\s*of\s*26/);
    expect(dom.querySelector('.focal-player .state')?.textContent).toBe('Completed');
    expect(dom.querySelector('.focal-player .event')?.textContent).toContain('Pools · Pool A1');
    expect(dom.textContent).not.toMatch(/Snapshot captured|Published bracket start|This run is complete/);
    expect(dom.textContent).toContain('Grand Final Reset');
    expect(dom.textContent).toContain('Numeric score not reported');
    expect(dom.textContent).toContain('Completion time not reported');
    expect(dom.textContent).not.toContain('Next opponent');
    expect(dom.querySelector('.played-sets li:last-child a')?.getAttribute('href')).toContain('/set/1007');
    http.expectNone(environment.apiUrl + '/user/Csrf');
    http.expectNone(api + '/Snapshots');
  });

  it('preserves DQ text and unreported results without adding byes to the win/loss record', () => {
    const snapshot = testCompletedSnapshot();
    snapshot.byeCount = 1;
    Object.assign(snapshot.playedSets![0], { displayScore: 'W - DQ', playerScore: null, opponentScore: null });
    Object.assign(snapshot.playedSets![1], { result: 'Unresolved', playerScore: null, opponentScore: null });
    start(testWatch({ snapshot, rounds: [snapshot] }), true);
    const dom: HTMLElement = fixture.nativeElement;
    expect(dom.querySelector('.run-record')?.textContent).toContain('6 wins · 1 loss · 8 completed sets · 1 result unreported');
    expect(dom.querySelector('.played-sets li:first-child')?.textContent).toContain('Score: W - DQ');
    expect(dom.querySelector('.played-sets li:nth-child(2)')?.textContent).toContain('Result unreported');
    expect(dom.querySelector('.played-sets li:nth-child(2)')?.textContent).toContain('Numeric score not reported');
    expect(dom.textContent).toContain('1 bye excluded');
  });

  it('distinguishes legacy or missing history from a verified zero-match run', () => {
    const snapshot = testSnapshot({ state: 'Completed', path: [] });
    const component = start(testWatch({ snapshot, rounds: [snapshot] }), true);
    expect(fixture.nativeElement.textContent).toContain('not captured in this snapshot');
    for (const playedSets of [null, undefined]) {
      const unknown = { ...snapshot, playedSetsStatus: 'Complete' as const, playedSets };
      component.result = testWatch({ snapshot: unknown, rounds: [unknown] }); fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('not captured in this snapshot');
      expect(fixture.nativeElement.textContent).not.toContain('No completed head-to-head sets');
    }
    const empty = { ...snapshot, playedSetsStatus: 'Complete' as const, playedSets: [] };
    component.result = testWatch({ snapshot: empty, rounds: [empty] }); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No completed head-to-head sets');
    expect(fixture.nativeElement.textContent).not.toContain('not captured in this snapshot');
  });


  for (const anonymous of [false, true]) {
    it(`shows tournament and player inputs immediately when ${anonymous ? 'signed out' : 'signed in'}`, () => {
      start(undefined, anonymous);
      expect(fixture.nativeElement.querySelector('#runner-tournament')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('#runner-player-query')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('label[for="runner-player-query"]').textContent).toContain('Player name');
      expect(fixture.nativeElement.querySelector('fieldset').disabled).toBe(anonymous);
      http.expectNone(api + '/Lookup');
    });
  }

  it('finds a player in a single event from one submission and uses the trimmed exact name', () => {
    const view = start(); view.tournamentInput = 'https://start.gg/' + testEventSlug;
    view.playerQuery = '  Mirror  '; view.findPlayers(); csrf();
    const discovery = http.expectOne(api + '/Lookup');
    expect(discovery.request.body).toEqual({ tournamentSlug: testEventSlug });
    discovery.flush({ events: [{ eventId: 10, eventSlug: testEventSlug, name: 'Singles', game: null }], players: [] });
    const player = http.expectOne(api + '/Lookup');
    expect(player.request.body).toEqual({ tournamentSlug: testEventSlug, playerName: 'Mirror' });
    player.flush({ events: [], players: [{ startggPlayerId: 100, entrantId: 20, gamerTag: 'Mirror' }] });
    expect(view.playerId).toBe(100); expect(view.lookupBusy).toBeFalse();
    view.tournamentInput = 'tournament/other'; view.resetEvents();
    expect(view.playerQuery).toBe('  Mirror  '); expect(view.playerId).toBeNull(); expect(view.eventSlug).toBe('');
    view.generate(); http.expectNone(api + '/Snapshots');
  });

  it('validates external IDs before discovery and displays an empty player lookup', () => {
    const view = start(); view.tournamentInput = testEventSlug; view.playerMode = 'id';
    view.playerQuery = '2147483648'; view.findPlayers();
    expect(view.lookupError).toContain('positive Start.gg player ID'); http.expectNone(api + '/Lookup');
    view.playerQuery = '100'; view.findPlayers(); csrf();
    http.expectOne(api + '/Lookup').flush({ events: [{ eventId: 10, eventSlug: testEventSlug, name: 'Singles', game: null }], players: [] });
    const player = http.expectOne(api + '/Lookup');
    expect(player.request.body).toEqual({ tournamentSlug: testEventSlug, startggPlayerId: 100 });
    player.flush({ events: [], players: [] }); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No entrant matches this player');
    expect(view.playerId).toBeNull();
  });

  it('requires explicit game and duplicate gamerTag selections and sends the external ID without OAuth', () => {
    const view = start(); view.tournamentInput = 'tournament/autumn-clash'; view.playerQuery = 'Mirror'; view.findPlayers(); csrf();
    http.expectOne(api + '/Lookup').flush({ events: [
      { eventId: 10, eventSlug: testEventSlug, name: 'Singles', game: 'Street Fighter 6' },
      { eventId: 11, eventSlug: 'tournament/autumn-clash/event/tekken', name: 'Singles', game: 'Tekken 8' }
    ], players: [] });
    expect(view.eventSlug).toBe('');
    http.expectNone(api + '/Lookup'); expect(view.playerQuery).toBe('Mirror');
    view.findPlayers(); http.expectNone(api + '/Lookup');
    view.eventSlug = testEventSlug; view.playerQuery = 'Mirror'; view.findPlayers();
    http.expectOne(api + '/Lookup').flush({ events: [], players: [
      { startggPlayerId: 100, entrantId: 20, gamerTag: 'Mirror' }, { startggPlayerId: 101, entrantId: 21, gamerTag: 'Mirror' }
    ] });
    expect(view.playerId).toBeNull(); expect(view.players.length).toBe(2);
    view.generate(); http.expectNone(api + '/Snapshots');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    view.playerId = 101; view.generate(); const request = http.expectOne(api + '/Snapshots');
    expect(request.request.body).toEqual({ eventSlug: testEventSlug, startggPlayerId: 101, forceRefresh: false });
    request.flush(testWatch()); expect(navigate).toHaveBeenCalledWith(['/bracket-runner', testWatchId]);
    expect(users.startgg()).toBeNull();
  });
  it('shows empty lookup results without inventing entrants', () => {
    const view = start(); view.tournamentInput = 'tournament/empty'; view.playerQuery = 'Mirror'; view.findPlayers(); csrf();
    http.expectOne(api + '/Lookup').flush({ events: [], players: [] }); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No supported singles events');
  });
  it('reads shared watches anonymously and preserves the sign-in return URL', () => {
    const view = start(testWatch(), true);
    expect(view.shareUrl).toContain('/bracket-runner/' + testWatchId); expect(view.canRefresh).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href*="returnTo"]').getAttribute('href')).toContain(testWatchId);
    expect(fixture.nativeElement.textContent).toContain('Rival');
    expect(fixture.nativeElement.textContent).not.toContain('Selected player');
    http.expectNone(environment.apiUrl + '/user/Csrf'); http.expectNone(api + '/Snapshots');
  });
  it('polls 202 without overlapping GETs and cancels on navigation', fakeAsync(() => {
    start(testWatch({ outcome: 'Refreshing' })); tick(5000); const read = http.expectOne(readUrl);
    tick(10_000); http.expectNone(readUrl);
    fixture.destroy(); expect(read.cancelled).toBeTrue(); tick(30_000); http.expectNone(readUrl);
  }));
  it('resumes with a public read after navigation during refresh without replaying POST', () => {
    const view = start(testWatch()); view.refresh(); csrf();
    const request = http.expectOne(api + '/Snapshots'); fixture.destroy(); expect(request.cancelled).toBeTrue();
    start(testWatch({ outcome: 'Refreshing' }));
    expect(fixture.componentInstance.result?.snapshot?.snapshotId).toBe(testSnapshot().snapshotId);
    http.expectNone(api + '/Snapshots');
  });
  it('guards only manual checks and lets an uncertain write reconcile immediately', fakeAsync(() => {
    const view = start(testWatch());
    view.checkSnapshot(true);
    http.expectOne(readUrl).flush(testWatch());
    tick(399);
    view.checkSnapshot(true);
    http.expectNone(readUrl);
    view.refresh(); csrf();
    http.expectOne(api + '/Snapshots').error(new ProgressEvent('error'));
    http.expectOne(readUrl).flush(testWatch());
    expect(view.recoveryRequired).toBeFalse();
    tick(1);
    view.checkSnapshot(true);
    http.expectOne(readUrl).flush(testWatch());
    fixture.destroy();
  }));
  it('keeps cards after an ambiguous refresh and reads before enabling another force POST', () => {
    const view = start(testWatch()); view.refresh(); csrf();
    http.expectOne(api + '/Snapshots').error(new ProgressEvent('error'));
    expect(view.recoveryRequired).toBeTrue(); expect(view.canRefresh).toBeFalse();
    const recovery = http.expectOne(readUrl); view.refresh(); http.expectNone(api + '/Snapshots');
    recovery.flush(testWatch({ lastError: 'Refresh unavailable.' })); fixture.detectChanges();
    expect(view.recoveryRequired).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Showing the last successful snapshot');
    expect(fixture.nativeElement.textContent).toContain('Rival');
  });
  it('honors shared cooldown and Retry-After', fakeAsync(() => {
    const view = start(testWatch()); view.refresh(); csrf();
    http.expectOne(api + '/Snapshots').flush(testWatch({ outcome: 'Cooldown', refreshAllowedAt: new Date(Date.now() + 60_000).toISOString() }),
      { status: 429, statusText: 'Cooldown', headers: { 'Retry-After': '60' } });
    expect(view.cooldown).toBe(60); expect(view.canRefresh).toBeFalse();
    view.refresh(); http.expectNone(api + '/Snapshots'); fixture.destroy();
  }));
  it('honors a public read rate limit for polling and explicit checks', fakeAsync(() => {
    const view = start(testWatch()); view.checkSnapshot();
    http.expectOne(readUrl).flush(null, { status: 429, statusText: 'Too many requests', headers: { 'Retry-After': '60' } });
    expect(view.readWait).toBe(60); view.checkSnapshot(); http.expectNone(readUrl);
    tick(59_000); http.expectNone(readUrl);
    tick(1000); http.expectOne(readUrl).flush(testWatch());
    expect(view.readWait).toBe(0); fixture.destroy();
  }));
  it('keeps an initial failed capture shareable and recovers its external retry identity', () => {
    sessionStorage.setItem('sengoku.snapshot-selections.v1', JSON.stringify({ [testWatchId]: { eventSlug: testEventSlug, startggPlayerId: 100 } }));
    const view = start(testWatch({ snapshot: null, rounds: [], lastError: 'First capture failed.' }));
    expect(view.shareUrl).toContain(testWatchId); expect(view.canRefresh).toBeTrue();
    view.refresh(); csrf(); const request = http.expectOne(api + '/Snapshots');
    expect(request.request.body.startggPlayerId).toBe(100); request.flush(testWatch());
  });
  it('waits for a confirmed next pool and preserves each visited pool', fakeAsync(() => {
    const waiting = testSnapshot({ state: 'AwaitingNextRound', path: [] });
    const view = start(testWatch({ snapshot: waiting, rounds: [waiting] }));
    expect(view.rounds.length).toBe(1); expect(fixture.nativeElement.textContent).toContain('finished this pool');
    expect(fixture.nativeElement.textContent).not.toContain('Next opponent');
    tick(15_000);
    const next = testSnapshot({ snapshotId: 'new-capture', phaseGroupId: 41, phaseName: 'Top 32', poolName: 'B1' });
    http.expectOne(readUrl).flush(testWatch({ snapshot: next, rounds: [waiting, next] })); fixture.detectChanges();
    expect(view.rounds.length).toBe(2); expect(view.displayedSnapshot?.phaseGroupId).toBe(41);
    view.pool = '40'; fixture.detectChanges(); expect(view.displayedSnapshot?.phaseGroupId).toBe(40);
    expect(view.currentCapture).toBeFalse(); fixture.destroy();
  }));
  for (const state of ['Completed', 'Eliminated', 'Disqualified'] as const) {
    it(`stops polling for ${state} while retaining manual refresh`, fakeAsync(() => {
      const view = start(testWatch({ snapshot: testSnapshot({ state, path: [] }) }));
      tick(60_000); http.expectNone(readUrl); expect(view.canRefresh).toBeTrue(); fixture.destroy();
    }));
  }
  it('stops polling an unavailable watch', fakeAsync(() => {
    const view = start(testWatch()); view.checkSnapshot();
    http.expectOne(readUrl).flush(null, { status: 404, statusText: 'Not found' });
    expect(view.unavailable).toBeTrue(); expect(view.result).toBeNull();
    tick(60_000); http.expectNone(readUrl); fixture.destroy();
  }));
  it('handles expired CSRF and sessions through existing account flows without requiring ownership', () => {
    const view = start(testWatch()); view.refresh(); csrf();
    http.expectOne(api + '/Snapshots').flush(null, { status: 400, statusText: 'Bad Request' });
    expect(view.mutationError).toContain('refresh your session');
    expect(view.mutationError).not.toContain('Link your Start.gg');
    view.refresh(); csrf(); http.expectOne(api + '/Snapshots').flush(null, { status: 401, statusText: 'Unauthorized' }); fixture.detectChanges();
    expect(users.account()).toBeNull(); expect(view.result?.snapshot).not.toBeNull(); expect(view.canRefresh).toBeFalse();
  });
  it('cancels protected lookup and clears choices when accounts change', () => {
    const view = start(); view.tournamentInput = 'tournament/test'; view.playerQuery = 'Mirror'; view.findPlayers(); csrf();
    const request = http.expectOne(api + '/Lookup'); users.account.set({ ...owner, userId: 2 }); fixture.detectChanges();
    expect(request.cancelled).toBeTrue(); expect(view.events).toEqual([]); expect(view.playerId).toBeNull();
  });
});
