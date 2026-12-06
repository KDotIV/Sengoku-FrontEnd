import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BracketSnapshotService, retryAfterAt, snapshotPollDelay } from './bracket-snapshot.service';
import { UserService } from './user.service';
import { testEventSlug, testSnapshot, testWatch, testWatchId } from './bracket-snapshot.test-data';
import { SnapshotReply } from './bracket-snapshot.models';
import { environment } from '../../environments/environment-api';

describe('Current-round snapshot HTTP contract', () => {
  let service: BracketSnapshotService;
  let users: UserService;
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/players/BracketRunner`;
  const selection = { eventSlug: testEventSlug, startggPlayerId: 100 };
  beforeEach(() => {
    sessionStorage.removeItem('sengoku.snapshot-selections.v1');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BracketSnapshotService); users = TestBed.inject(UserService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); sessionStorage.removeItem('sengoku.snapshot-selections.v1'); });
  function signIn(): void { users.account.set({ userId: 1, playerId: 999, userName: 'Analyst', isAdmin: false }); }
  function csrf(): void { http.expectOne(environment.apiUrl + '/user/Csrf').flush({ requestToken: 'token' }); }

  it('uses session and CSRF for lookup and external player IDs without requiring a verified link', () => {
    signIn();
    service.lookup('https://start.gg/tournament/autumn-clash').subscribe(); csrf();
    const lookup = http.expectOne(api + '/Lookup');
    expect(lookup.request.body).toEqual({ tournamentSlug: 'tournament/autumn-clash' });
    expect(lookup.request.withCredentials).toBeTrue();
    expect(lookup.request.headers.get('X-CSRF-TOKEN')).toBe('token');
    lookup.flush({ events: [], players: [] });
    service.generate(selection).subscribe();
    const request = http.expectOne(api + '/Snapshots');
    expect(request.request.body).toEqual({ ...selection, forceRefresh: false });
    expect(users.startgg()).toBeNull();
    request.flush(testWatch());
    expect(service.selection(testWatchId)).toEqual(selection);
  });
  it('keeps duplicate gamerTags and accepts explicit Start.gg ID lookup', () => {
    signIn(); let count = 0;
    service.lookup(testEventSlug, { playerName: 'Mirror' }).subscribe(result => count = result.players.length); csrf();
    http.expectOne(api + '/Lookup').flush({ events: [], players: [{ startggPlayerId: 1, gamerTag: 'Mirror' }, { startggPlayerId: 2, gamerTag: 'Mirror' }] });
    expect(count).toBe(2);
    service.lookup(testEventSlug, { startggPlayerId: 2 }).subscribe();
    const request = http.expectOne(api + '/Lookup');
    expect(request.request.body).toEqual({ tournamentSlug: testEventSlug, startggPlayerId: 2 });
    request.flush({ events: [], players: [] });
  });
  it('reads publicly without CSRF or credentials and retains good data during 202 refreshes', () => {
    service.read(testWatchId).subscribe();
    const read = http.expectOne(api + '/Snapshots/' + testWatchId);
    expect(read.request.withCredentials).toBeFalse(); read.flush(testWatch());
    signIn(); let reply!: SnapshotReply;
    service.generate(selection, true).subscribe(value => reply = value); csrf();
    const request = http.expectOne(api + '/Snapshots');
    expect(request.request.body.forceRefresh).toBeTrue();
    request.flush(testWatch({ outcome: 'Refreshing', snapshot: null, rounds: [] }), { status: 202, statusText: 'Accepted' });
    expect(reply.result.snapshot?.snapshotId).toBe(testSnapshot().snapshotId);
  });
  it('retains shared cooldown results and Retry-After, but does not swallow a general 429', () => {
    signIn(); let reply!: SnapshotReply;
    service.generate(selection, true).subscribe(value => reply = value); csrf();
    http.expectOne(api + '/Snapshots').flush(testWatch({ outcome: 'Cooldown' }), { status: 429, statusText: 'Cooldown', headers: { 'Retry-After': '60' } });
    expect(reply.result.snapshot).not.toBeNull(); expect(reply.retryAt!).toBeGreaterThan(Date.now() + 59_000);
    let error!: HttpErrorResponse;
    service.generate(selection, true).subscribe({ error: value => error = value });
    http.expectOne(api + '/Snapshots').flush('', { status: 429, statusText: 'Rate limited' });
    expect(error.status).toBe(429);
  });
  it('retains a watch ID and retry identity on an initial 503 without a snapshot', () => {
    signIn(); let reply!: SnapshotReply;
    service.generate(selection).subscribe(value => reply = value); csrf();
    http.expectOne(api + '/Snapshots').flush(testWatch({ snapshot: null, rounds: [], lastError: 'Refresh unavailable.' }), { status: 503, statusText: 'Unavailable' });
    expect(reply.result.watchId).toBe(testWatchId);
    service.forget(testWatchId);
    expect(service.selection(testWatchId)).toEqual(selection);
  });
  it('never repeats a force POST after ambiguous network failure', () => {
    signIn(); let failed = false;
    service.generate(selection, true).subscribe({ error: () => failed = true }); csrf();
    http.expectOne(api + '/Snapshots').error(new ProgressEvent('error'));
    expect(failed).toBeTrue(); http.expectNone(api + '/Snapshots');
  });
  it('rejects anonymous mutation, unsafe event identities and malformed watch URLs', () => {
    let failures = 0;
    service.generate(selection).subscribe({ error: () => failures++ });
    signIn();
    service.generate({ ...selection, eventSlug: 'tournament/parent' }).subscribe({ error: () => failures++ });
    service.read('../private').subscribe({ error: () => failures++ });
    expect(failures).toBe(3); http.expectNone(environment.apiUrl + '/user/Csrf');
  });
  it('stops completed watches, polls leases, and treats due times as an earliest check', () => {
    expect(snapshotPollDelay(testWatch({ snapshot: testSnapshot({ state: 'Completed' }) }))).toBeNull();
    expect(snapshotPollDelay(testWatch({ outcome: 'Refreshing', snapshot: testSnapshot({ state: 'Completed' }) }))).toBe(5000);
    expect(snapshotPollDelay(testWatch({ nextCheckAt: new Date(60_000).toISOString() }), 0)).toBe(30_000);
    expect(retryAfterAt(new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': 'Thu, 01 Jan 1970 00:01:00 GMT' }) }), 0)).toBe(60_000);
  });
});
