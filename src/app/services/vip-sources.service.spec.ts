import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment-api';
import { UserService } from './user.service';
import { VipSource } from './vip-sources.models';
import { VipSourcesService } from './vip-sources.service';

const source: VipSource = {
  key: 'synthetic-weekly', name: 'Synthetic weekly', kind: 'twitch', externalId: 'syntheticlocal',
  timeZone: 'America/New_York', enabled: false, version: 0,
  windows: [{ dayOfWeek: 0, startsAt: '19:00', durationMinutes: 240, gameId: null }]
};

describe('VIP Provider and public Junes contracts', () => {
  let service: VipSourcesService;
  let http: HttpTestingController;
  let originalJunes: string;
  const base = environment.apiUrl + '/admin/vip-sources';
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(VipSourcesService); http = TestBed.inject(HttpTestingController);
    originalJunes = environment.junesApiUrl;
  });
  afterEach(() => { environment.junesApiUrl = originalJunes; http.verify(); });
  function csrf(): void {
    const request = http.expectOne(environment.apiUrl + '/user/Csrf');
    expect(request.request.withCredentials).toBeTrue(); request.flush({ requestToken: 'synthetic-csrf' });
  }
  it('lists complete versioned definitions with the existing session helper', () => {
    service.list().subscribe(result => expect(result).toEqual([{ ...source, version: 1 }]));
    const request = http.expectOne(base);
    expect(request.request.withCredentials).toBeTrue();
    expect(request.request.headers.has('X-Junes-Admin-Key')).toBeFalse();
    request.flush([{ ...source, version: 1 }]);
  });
  it('creates with explicit false/zero/Sunday values and disables with a full versioned PUT', () => {
    service.save(source).subscribe(result => expect(result.version).toBe(1)); csrf();
    const create = http.expectOne(base + '/' + source.key);
    expect(create.request.method).toBe('PUT'); expect(create.request.withCredentials).toBeTrue();
    expect(create.request.headers.get('X-CSRF-TOKEN')).toBe('synthetic-csrf');
    expect(create.request.body).toEqual(source);
    create.flush({ ...source, version: 1 });
    service.save({ ...source, version: 7, enabled: false }).subscribe(result => expect(result.version).toBe(8));
    const disable = http.expectOne(base + '/' + source.key);
    expect(disable.request.body).toEqual({ ...source, version: 7, enabled: false });
    disable.flush({ ...source, version: 8 });
  });
  it('snapshots the full request while CSRF is pending and never sends account or gateway fields', () => {
    const draft = { ...structuredClone(source), userId: 123, role: 'Admin', gatewayKey: 'never-send' };
    service.save(draft).subscribe();
    draft.name = 'Changed later'; draft.windows[0].dayOfWeek = 3;
    csrf();
    const request = http.expectOne(base + '/' + source.key);
    expect(request.request.body).toEqual(source);
    expect(request.request.headers.has('X-Junes-Admin-Key')).toBeFalse();
    request.flush({ ...source, version: 1 });
  });
  it('rejects partial list records rather than inventing enabled, version or windows', () => {
    for (const missing of ['key', 'name', 'kind', 'externalId', 'timeZone', 'enabled', 'windows', 'version']) {
      const value: Record<string, unknown> = { ...source, version: 1 }; delete value[missing];
      service.list().subscribe({ next: () => fail('Incomplete definition accepted'), error: error => expect(error.message).toContain('incomplete') });
      http.expectOne(base).flush([value]);
    }
  });
  it('rejects duplicate, oversized and unsaved registry responses', () => {
    const valid = { ...source, version: 1 };
    for (const result of [[source], [valid, valid], Array.from({ length: 101 }, (_, i) => ({ ...valid, key: 'source-' + i }))]) {
      service.list().subscribe({ next: () => fail('Invalid registry accepted'), error: error => expect(error.message).toContain('incomplete') });
      http.expectOne(base).flush(result);
    }
  });
  it('does not confirm mismatched keys, versions or incomplete successful saves', () => {
    let first = true;
    for (const value of [{ version: 1 }, { ...source, key: 'different-key', version: 1 }, { ...source, version: 3 }]) {
      service.save(source).subscribe({ next: () => fail('Invalid save accepted'), error: error => expect(error.message).toContain('could not be confirmed') });
      if (first) { csrf(); first = false; }
      http.expectOne(base + '/' + source.key).flush(value);
    }
  });
  it('rejects unsafe keys, invalid windows and uneditable versions before requesting CSRF', () => {
    for (const value of [
      { ...source, key: '../escape' }, { ...source, key: 'invalid\n' }, { ...source, version: -1 }, { ...source, version: 2147483647 },
      { ...source, version: 1.5 }, { ...source, externalId: 'https://twitch.tv/local' },
      { ...source, windows: [{ ...source.windows[0], dayOfWeek: 7 }] },
      { ...source, windows: [{ ...source.windows[0], durationMinutes: 0 }] }
    ]) {
      service.save(value).subscribe({ next: () => fail('Invalid write sent'), error: error => expect(error.message).toContain('complete VIP source') });
    }
    http.expectNone(() => true);
  });
  it('passes 409 and transport errors to the editor without replaying the write', () => {
    service.save(source).subscribe({ error: error => expect(error.status).toBe(409) }); csrf();
    http.expectOne(base + '/' + source.key).flush({}, { status: 409, statusText: 'Conflict' });
    http.expectNone(base + '/' + source.key);
    service.save(source).subscribe({ error: error => expect(error.status).toBe(0) });
    http.expectOne(base + '/' + source.key).error(new ProgressEvent('error'));
    http.expectNone(base + '/' + source.key);
  });
  it('uses UserService session invalidation on denied authenticated reads', () => {
    const users = TestBed.inject(UserService);
    users.account.set({ userId: 1, playerId: 2, userName: 'Synthetic', isAdmin: true });
    service.list().subscribe({ error: () => {} });
    http.expectOne(base).flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(users.account()).toBeNull();
  });
  it('reads public enabled games without session, CSRF or gateway credentials', () => {
    environment.junesApiUrl = 'https://junes.example.test';
    service.channels().subscribe(result => expect(result).toEqual([{ gameId: 43868, name: 'Synthetic game' }]));
    const request = http.expectOne('https://junes.example.test/api/tv/channels');
    expect(request.request.withCredentials).toBeFalse();
    expect(request.request.headers.has('X-CSRF-TOKEN')).toBeFalse();
    expect(request.request.headers.has('X-Junes-Admin-Key')).toBeFalse();
    request.flush([{ gameId: 43868, name: 'Synthetic game' }]);
    http.expectNone(environment.apiUrl + '/user/Csrf');
  });
  it('keeps missing/misconfigured Junes origins unavailable instead of inventing a host', () => {
    for (const origin of ['', 'not-a-url', 'http://junes.example.test', 'https://junes.example.test/api', 'https://user:pass@junes.example.test']) {
      environment.junesApiUrl = origin;
      service.channels().subscribe({ next: () => fail('Invalid origin accepted'), error: error => expect(error.message).toContain('Junes API address') });
    }
    http.expectNone(() => true);
  });
  it('rejects invalid or duplicate channel identities while allowing an empty catalogue', () => {
    environment.junesApiUrl = 'https://junes.example.test';
    const game = { gameId: 43868, name: 'Synthetic game' };
    for (const value of [[{ gameId: 0, name: 'Invalid' }], [game, game], [{ id: 43868, name: 'Wrong wire field' }]]) {
      service.channels().subscribe({ next: () => fail('Invalid channels accepted'), error: error => expect(error.message).toContain('catalogue') });
      http.expectOne('https://junes.example.test/api/tv/channels').flush(value);
    }
    service.channels().subscribe(result => expect(result).toEqual([]));
    http.expectOne('https://junes.example.test/api/tv/channels').flush([]);
  });
});
