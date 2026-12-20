import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment-api';
import {
  OperatorCommand, OperatorReceipt, OperatorStatus, ScheduleCommit, SchedulePreview, ScheduleProposal, utcMicros
} from './tv-operations.models';
import { TvOperationsService } from './tv-operations.service';
import { UserService } from './user.service';

const admin = { userId: 12, playerId: 98, userName: 'Synthetic operator', isAdmin: true };
const requestId = 'abcdef01-0000-4000-8000-000000000001';
const current = {
  airingId: 'abcdef01-0000-4000-8000-000000000002', programId: 'abcdef01-0000-4000-8000-000000000003',
  title: 'Synthetic tournament', startsAt: '2026-12-19T20:00:00.123456Z', endsAt: '2026-12-19T22:00:00Z'
};
const game = { gameId: 43868, guideVersion: 3, scheduleRevision: 9, state: 'reserved', canMarkDelayed: true,
  windows: [current], current, next: null };
const serverTime = '2026-12-19T20:08:00Z';
const status: OperatorStatus = {
  version: 0, refreshVersion: 0, completedRefresh: 0, halted: false, draining: false, serverTime, games: [game],
  apiReady: true, workerFresh: true, synchronized: true, appliedVersion: 0, heartbeatAt: serverTime
};
const target = {
  gameId: game.gameId, expectedScheduleRevision: game.scheduleRevision, airingId: current.airingId, programId: current.programId,
  originalStartsAt: current.startsAt, originalEndsAt: current.endsAt
};
const decision = { requestId, reason: 'A previous bracket is still on air.', confirm: true };
const delay: OperatorCommand = { ...target, ...decision, action: 'markDelayed', expectedVersion: 0 };
const receipt: OperatorReceipt = { requestId, action: 'markDelayed', version: 1, refreshVersion: 0, halted: false, serverTime };
const change = { ...target, startsAt: current.startsAt, endsAt: '2026-12-19T22:30:00Z' };
const proposal: ScheduleProposal = { expectedVersion: 0, changes: [change, { ...change, gameId: 49783 }] };
const preview: SchedulePreview = {
  ...proposal, serverTime, expiresAt: '2026-12-19T20:10:00Z', previewToken: 'synthetic_preview-1',
  impacts: proposal.changes.map(item => ({
    gameId: item.gameId, programmingDate: '2026-12-19', startsAt: item.originalEndsAt, endsAt: item.endsAt,
    before: { kind: 'gap' }, after: { kind: 'plannedLive', title: current.title, airingId: item.airingId, programId: item.programId }
  }))
};
const commit: ScheduleCommit = { ...proposal, ...decision, previewToken: preview.previewToken };

describe('TV_FGC operator requests through Provider', () => {
  let service: TvOperationsService;
  let users: UserService;
  let http: HttpTestingController;
  const base = environment.apiUrl + '/admin/junes/operations';
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TvOperationsService);
    users = TestBed.inject(UserService);
    users.account.set(admin);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function csrf(): void {
    const request = http.expectOne(environment.apiUrl + '/user/Csrf');
    expect(request.request.withCredentials).toBeTrue();
    request.flush({ requestToken: 'synthetic-csrf' });
  }
  function post(route: string, body: unknown) {
    const session = http.expectOne({ url: environment.apiUrl + '/user/Session', method: 'GET' });
    expect(session.request.withCredentials).toBeTrue();
    session.flush(admin);
    const call = http.expectOne({ url: base + route, method: 'POST' });
    expect(call.request.withCredentials).toBeTrue();
    expect(call.request.headers.get('X-CSRF-TOKEN')).toBe('synthetic-csrf');
    expect(call.request.headers.has('X-Junes-Admin-Key')).toBeFalse();
    expect(call.request.headers.has('X-Junes-Operator-Id')).toBeFalse();
    expect(call.request.body).toEqual(body);
    return call;
  }
  function rejected(call: Observable<unknown>): void {
    call.subscribe({ next: () => fail('Unexpected operator result'), error: error => expect(error).toBeTruthy() });
  }

  it('reads current status with the active account and preserves zero and false values', () => {
    service.status().subscribe(value => expect(value).toEqual(status));
    const read = http.expectOne({ url: base + '/status', method: 'GET' });
    expect(read.request.withCredentials).toBeTrue();
    read.flush(status);
  });

  it('rejects incomplete, duplicate or cross-operator status data', () => {
    for (const invalid of [
      { ...status, version: -1 }, { ...status, latest: receipt }, { ...status, games: [game, game] },
      { ...status, workerFresh: null }, { ...status, games: [{ ...game, canMarkDelayed: undefined }] },
      { ...status, games: [{ ...game, current: { ...current, endsAt: current.startsAt } }] }
    ]) {
      rejected(service.status());
      http.expectOne(base + '/status').flush(invalid);
    }
  });

  it('does not send anonymous, non-admin or stale-account requests', () => {
    const earlier = service.command(delay);
    users.account.set({ ...admin, userId: 13 });
    rejected(earlier);
    for (const identity of [null, { ...admin, isAdmin: false }]) {
      users.account.set(identity);
      for (const call of [service.status(), service.command(delay), service.receipt(requestId),
        service.preview(proposal), service.commit(commit)]) rejected(call);
    }
    http.expectNone(() => true);
  });

  it('keeps the hosted operations API off on a loopback origin even for a signed-in administrator', () => {
    const original = environment.production;
    try {
      environment.production = true;
      for (const call of [service.status(), service.command(delay), service.receipt(requestId),
        service.preview(proposal), service.commit(commit)]) rejected(call);
      http.expectNone(() => true);
    } finally {
      environment.production = original;
    }
  });

  it('discards a late private receipt and cancels an account change during CSRF', () => {
    rejected(service.receipt(requestId));
    const pending = http.expectOne(base + '/receipts/' + requestId);
    rejected(service.command(delay));
    users.clearSession();
    pending.flush(receipt);
    csrf();
    http.expectNone(base + '/commands');
  });

  it('blocks submission when session restoration revokes Admin during the CSRF read', () => {
    rejected(service.commit(commit));
    users.restoreSession().subscribe();
    http.expectOne(environment.apiUrl + '/user/Session').flush({ ...admin, isAdmin: false });
    csrf();
    http.expectNone(base + '/adjustments/commit');
  });

  it('blocks a different signed-in admin after CSRF, even when another tab changed the cookie', () => {
    rejected(service.command(delay));
    csrf();
    http.expectOne(environment.apiUrl + '/user/Session').flush({ ...admin, userId: 19 });
    expect(users.account()).toBeNull();
    http.expectNone(() => true);
  });

  it('blocks a role change between preview and commit even with a cached CSRF token', () => {
    service.preview(proposal).subscribe();
    csrf();
    post('/adjustments/preview', proposal).flush(preview);
    rejected(service.commit(commit));
    http.expectOne(environment.apiUrl + '/user/Session').flush({ ...admin, isAdmin: false });
    expect(users.account()).toBeNull();
    http.expectNone(() => true);
  });

  it('ignores a late matching session response after a sign-out', () => {
    rejected(service.preview(proposal));
    csrf();
    const session = http.expectOne(environment.apiUrl + '/user/Session');
    users.clearSession();
    session.flush(admin);
    expect(users.account()).toBeNull();
    http.expectNone(() => true);
  });

  it('snapshots a confirmed delay before CSRF and omits arbitrary operator and media fields', () => {
    const draft = { ...delay, actor: 'ignored', url: 'https://example.test' };
    service.command(draft).subscribe(value => expect(value).toEqual(receipt));
    draft.reason = 'Changed after submitting';
    csrf();
    post('/commands', delay).flush(receipt);
  });

  it('accepts a strictly narrower edit and requires a matching receipt', () => {
    const edit: OperatorCommand = { ...delay, action: 'editSlot', startsAt: current.startsAt, endsAt: '2026-12-19T21:30:00Z' };
    service.command(edit).subscribe(value => expect(value.action).toBe('editSlot'));
    csrf();
    post('/commands', edit).flush({ ...receipt, action: 'editSlot' });
    for (const invalid of [{ ...receipt, requestId: current.programId }, { ...receipt, version: 2 },
      { ...receipt, action: 'adjustSchedule' }, { ...receipt, refreshVersion: null }]) {
      rejected(service.command(delay));
      post('/commands', delay).flush(invalid);
    }
  });

  it('recovers a decision only by its requested UUID without resubmitting', () => {
    service.receipt(requestId).subscribe(value => expect(value).toEqual(receipt));
    const read = http.expectOne({ method: 'GET', url: base + '/receipts/' + requestId });
    expect(read.request.withCredentials).toBeTrue();
    read.flush(receipt);
    rejected(service.receipt(requestId));
    http.expectOne(base + '/receipts/' + requestId).flush({ ...receipt, requestId: current.programId });
    rejected(service.receipt('../status'));
    rejected(service.receipt('00000000-0000-0000-0000-000000000000'));
  });

  it('reviews all impacts and submits the separately confirmed proposal without extra fields', () => {
    const draft = structuredClone(proposal);
    service.preview(draft).subscribe(value => expect(value).toEqual(preview));
    draft.changes[0].endsAt = current.endsAt;
    csrf();
    post('/adjustments/preview', proposal).flush(preview);
    http.expectNone(base + '/adjustments/commit');
    service.commit({ ...preview, ...decision }).subscribe(value => expect(value.action).toBe('adjustSchedule'));
    post('/adjustments/commit', commit).flush({ ...receipt, action: 'adjustSchedule' });
  });

  it('matches UTC instants across wire formats while preserving the last microsecond', () => {
    const normalized = '2026-12-19T20:00:00.1234560+00:00';
    expect(utcMicros(normalized)).toBe(utcMicros(current.startsAt));
    expect(utcMicros('2026-12-19T20:00:00.123457Z')).toBe(utcMicros(normalized)! + 1n);
    for (const stamp of ['2026-02-29T12:00:00Z', '2026-12-19T20:00:00', '2026-12-19T20:00:00.1234567Z',
      '2026-12-19T20:00:00-05:00']) expect(utcMicros(stamp)).toBeNull();
    service.preview(proposal).subscribe(result => expect(result.changes[0].startsAt).toBe(normalized));
    csrf();
    post('/adjustments/preview', proposal).flush({
      ...preview, changes: proposal.changes.map(c => ({ ...c, startsAt: normalized }))
    });
  });

  it('rejects reordered, altered, expired or incomplete previews', () => {
    const impact = preview.impacts[0];
    let first = true;
    for (const invalid of [
      { expectedVersion: 1 }, { previewToken: 'not/a/token' }, { expiresAt: serverTime },
      { changes: [...proposal.changes].reverse() }, { changes: [{ ...change, startsAt: '2026-12-19T20:00:00.123457Z' }, proposal.changes[1]] },
      { impacts: [impact] }, { impacts: [...preview.impacts, { ...impact, gameId: 18 }] },
      { impacts: [{ ...impact, programmingDate: '2026-02-29' }, preview.impacts[1]] },
      { impacts: [{ ...impact, after: { kind: 'other' } }, preview.impacts[1]] }
    ]) {
      rejected(service.preview(proposal));
      if (first) { csrf(); first = false; }
      post('/adjustments/preview', proposal).flush({ ...preview, ...invalid });
    }
  });

  it('blocks invalid commands, duplicate targets and unconfirmed commits before any request', () => {
    for (const fields of [
      { confirm: false }, { reason: '    ' }, { reason: 'two\nlines' }, { reason: 'x'.repeat(301) },
      { expectedScheduleRevision: 0 }, { originalStartsAt: current.endsAt }, { startsAt: current.startsAt },
      { action: 'editSlot' as const, startsAt: current.startsAt, endsAt: current.endsAt }
    ]) rejected(service.command({ ...delay, ...fields }));
    for (const changes of [[], [change, change], Array(33).fill(change), [{ ...change, endsAt: current.endsAt }]]) {
      rejected(service.preview({ ...proposal, changes }));
    }
    rejected(service.commit({ ...commit, confirm: false }));
    rejected(service.commit({ ...commit, previewToken: '' }));
    http.expectNone(() => true);
  });

  it('propagates conflicts, uncertain writes and authentication errors without retries', () => {
    service.command(delay).subscribe({ error: error => expect(error.status).toBe(409) });
    csrf();
    post('/commands', delay).flush({}, { status: 409, statusText: 'Conflict' });
    service.commit(commit).subscribe({ error: error => expect(error.status).toBe(0) });
    post('/adjustments/commit', commit).error(new ProgressEvent('error'));
    service.status().subscribe({ error: error => expect(error.status).toBe(401) });
    http.expectOne(base + '/status').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(users.account()).toBeNull();
    http.expectNone(() => true);
  });
});
