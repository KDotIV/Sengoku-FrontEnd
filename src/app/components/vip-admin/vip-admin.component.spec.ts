import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { AccountIdentity, UserService } from '../../services/user.service';
import { VipSourcesService } from '../../services/vip-sources.service';
import { VipChannel, VipSource } from '../../services/vip-sources.models';
import { VipAdminComponent } from './vip-admin.component';

describe('VIP source administration', () => {
  const account = (isAdmin = true, userId = 1): AccountIdentity => ({ userId, playerId: userId + 1, userName: 'Local', isAdmin });
  const source = (overrides: Partial<VipSource> = {}): VipSource => ({
    key: 'weekly-fights', name: 'Weekly fights', kind: 'twitch', externalId: 'weekly_fights', timeZone: 'America/New_York',
    enabled: true, windows: [{ dayOfWeek: 0, startsAt: '00:00', durationMinutes: 60, gameId: 7 }], version: 3, ...overrides
  });
  const httpError = (status: number) => new HttpErrorResponse({ status, error: { message: 'Private upstream diagnostics' } });

  function setup(options: { identity?: AccountIdentity | null; list?: Observable<VipSource[]>; channels?: Observable<VipChannel[]> } = {}) {
    const users = {
      ready: signal(true), account: signal<AccountIdentity | null>(options.identity === undefined ? account() : options.identity),
      restoreSession: jasmine.createSpy('restoreSession')
    };
    const service = jasmine.createSpyObj<VipSourcesService>('vipSources', ['list', 'save', 'channels']);
    service.list.and.returnValue(options.list ?? of([source()]));
    service.channels.and.returnValue(options.channels ?? of([{ gameId: 7, name: 'Street Fighter 6' }]));
    service.save.and.callFake(request => of({ ...structuredClone(request), version: request.version + 1 }));
    TestBed.configureTestingModule({ imports: [VipAdminComponent], providers: [provideRouter([]),
      { provide: UserService, useValue: users }, { provide: VipSourcesService, useValue: service }] });
    const fixture = TestBed.createComponent(VipAdminComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, users, service };
  }

  it('guards rapid game catalogue reloads independently from source reconciliation', fakeAsync(() => {
    const { component, service, fixture } = setup();
    component.reloadChannels();
    tick(399);
    component.reloadChannels();
    expect(service.channels).toHaveBeenCalledTimes(2);
    component.reload();
    expect(service.list).toHaveBeenCalledTimes(2);
    tick(1);
    component.reloadChannels();
    expect(service.channels).toHaveBeenCalledTimes(3);
    fixture.destroy();
  }));

  it('does not expose management or request protected data to anonymous and regular accounts', () => {
    const { fixture, component, users, service } = setup({ identity: null });
    expect(fixture.nativeElement.textContent).toContain('Sign in with an administrator');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    users.account.set(account(false)); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Administrator access is required');
    component.draft = source({ version: 0 }); component.save();
    expect(service.list).not.toHaveBeenCalled();
    expect(service.channels).not.toHaveBeenCalled();
    expect(service.save).not.toHaveBeenCalled();
  });

  it('clears drafts and cancels pending writes when the account changes or loses its admin role', () => {
    const { fixture, component, users, service } = setup();
    component.select(source()); component.draft.name = 'Private unsaved name';
    const pending = new Subject<VipSource>(); service.save.and.returnValue(pending);
    component.save(); expect(pending.observed).toBeTrue();
    users.account.set(account(true, 9)); fixture.detectChanges();
    expect(pending.observed).toBeFalse();
    expect(component.selected).toBeNull(); expect(component.draft.name).toBe('');
    expect(component.reviewRequired).toBeFalse(); expect(component.notice).toBe('');
    pending.next(source({ name: 'Previous account result', version: 4 }));
    expect(component.draft.name).toBe('');

    component.select(source()); component.draft.name = 'Another private draft';
    const nextPending = new Subject<VipSource>(); service.save.and.returnValue(nextPending);
    component.save();
    users.account.set(account(false, 9)); fixture.detectChanges();
    expect(nextPending.observed).toBeFalse();
    expect(component.items).toEqual([]); expect(component.draft.name).toBe('');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('clears protected state on a server 403 and restores access only after an explicit session check', () => {
    const { fixture, component, service, users } = setup();
    component.select(source()); component.draft.name = 'Unsaved';
    service.save.and.returnValue(throwError(() => httpError(403))); component.save();
    fixture.detectChanges(); fixture.detectChanges();
    expect(component.access.allowed()).toBeFalse();
    expect(component.draft.name).toBe(''); expect(component.items).toEqual([]);
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    component.reload(); expect(service.list).toHaveBeenCalledTimes(1);
    users.restoreSession.and.returnValue(of(users.account())); component.recheck(); fixture.detectChanges();
    expect(users.restoreSession).toHaveBeenCalledTimes(1);
    expect(component.access.allowed()).toBeTrue(); expect(service.list).toHaveBeenCalledTimes(2);
  });

  it('blocks creation until the registry has been successfully read', () => {
    const { component, service } = setup({ list: throwError(() => httpError(503)) });
    component.draft = source({ version: 0 }); component.save();
    expect(component.loaded).toBeFalse(); expect(component.canWrite).toBeFalse();
    expect(service.save).not.toHaveBeenCalled();
    service.list.and.returnValue(of([])); component.reload();
    expect(component.canWrite).toBeTrue(); expect(service.save).not.toHaveBeenCalled();
  });

  it('preserves a conflicting draft, reviews the current version, and waits for an explicit resave', () => {
    const { component, service } = setup();
    component.select(source()); component.draft.name = 'My revised name';
    const latest = source({ name: 'Other admin name', version: 4 });
    service.list.and.returnValue(of([latest])); service.save.and.returnValue(throwError(() => httpError(409)));
    component.save();
    expect(component.reviewRequired).toBeTrue(); expect(component.canWrite).toBeFalse();
    expect(component.latest).toEqual(latest); expect(component.draft.name).toBe('My revised name');
    expect(component.reviewRows.find(row => row.field === 'Name')).toEqual({ field: 'Name', draft: 'My revised name', saved: 'Other admin name' });
    component.save(); expect(service.save).toHaveBeenCalledTimes(1);
    component.keepDraft();
    expect(component.canWrite).toBeTrue(); expect(component.draft.version).toBe(4);
    expect(component.draft.name).toBe('My revised name'); expect(service.save).toHaveBeenCalledTimes(1);
    const pending = new Subject<VipSource>(); service.save.and.returnValue(pending); component.save();
    expect(service.save.calls.mostRecent().args[0].version).toBe(4);
  });

  it('cannot discard or resave a draft while conflict recovery has failed', () => {
    const { component, service } = setup();
    component.select(source()); component.draft.name = 'Preserve this draft';
    service.save.and.returnValue(throwError(() => httpError(409)));
    service.list.and.returnValue(throwError(() => httpError(503))); component.save();
    expect(component.reviewRequired).toBeTrue(); expect(component.recovered).toBeFalse();
    expect(component.canKeepDraft).toBeFalse(); expect(component.canWrite).toBeFalse();
    component.keepDraft(); component.useSaved(); component.save();
    expect(component.draft.name).toBe('Preserve this draft'); expect(service.save).toHaveBeenCalledTimes(1);
    service.list.and.returnValue(of([source({ version: 5 })])); component.reload(); component.useSaved();
    expect(component.draft).toEqual(source({ version: 5 })); expect(component.canWrite).toBeTrue();
  });

  it('matches an uncertain create by its submitted key and retains version zero and false in the request', () => {
    const { component, service } = setup({ list: of([]) });
    component.draft = source({ version: 0, enabled: false });
    service.save.and.returnValue(throwError(() => httpError(0)));
    const created = source({ version: 1, enabled: false });
    service.list.and.returnValue(of([source({ key: 'unrelated-source', version: 8 }), created])); component.save();
    expect(service.save.calls.mostRecent().args[0]).toEqual(source({ version: 0, enabled: false }));
    expect(component.latest).toEqual(created); expect(component.reviewRequired).toBeTrue();
    component.keepDraft(); expect(component.selected?.key).toBe('weekly-fights'); expect(component.draft.version).toBe(1);
    expect(component.draft.enabled).toBeFalse(); expect(service.save).toHaveBeenCalledTimes(1);
  });

  it('allows retrying an absent uncertain create only after a successful read and explicit review', () => {
    const { component, service } = setup({ list: of([]) });
    component.draft = source({ version: 0 });
    service.save.and.returnValue(throwError(() => httpError(504)));
    service.list.and.returnValue(throwError(() => httpError(503))); component.save();
    component.keepDraft(); expect(component.canWrite).toBeFalse();
    service.list.and.returnValue(of([])); component.reload();
    expect(component.canWrite).toBeFalse(); expect(component.latest).toBeNull();
    component.keepDraft(); expect(component.canWrite).toBeTrue(); expect(component.draft.version).toBe(0);
    expect(component.draft.key).toBe('weekly-fights'); expect(service.save).toHaveBeenCalledTimes(1);
  });

  it('does not turn a disappeared existing source into a version-zero create', () => {
    const { component, service } = setup(); component.select(source());
    service.save.and.returnValue(throwError(() => httpError(404))); service.list.and.returnValue(of([]));
    component.save(); component.keepDraft(); component.save();
    expect(component.reviewRequired).toBeTrue(); expect(component.canKeepDraft).toBeFalse();
    expect(component.draft.version).toBe(3); expect(service.save).toHaveBeenCalledTimes(1);
    component.useSaved(); expect(component.selected).toBeNull(); expect(component.draft.key).toBe('');
  });

  it('requires a current registry read after a save acknowledgement before allowing another change', () => {
    const { component, service } = setup(); component.select(source());
    component.draft.name = 'Saved name'; service.list.and.returnValue(throwError(() => httpError(503)));
    component.save(); component.keepDraft(); component.useSaved(); component.save();
    expect(component.reviewRequired).toBeTrue(); expect(component.canWrite).toBeFalse();
    expect(component.draft.name).toBe('Saved name'); expect(service.save).toHaveBeenCalledTimes(1);
    service.list.and.returnValue(of([source({ name: 'Saved name', version: 4 })])); component.reload();
    expect(component.canWrite).toBeTrue(); expect(component.selected?.version).toBe(4);
    expect(component.notice).toContain('Saved.'); expect(service.save).toHaveBeenCalledTimes(1);
  });

  it('recovers a malformed save response through the service error path without replaying the write', () => {
    const { component, service } = setup(); component.select(source()); component.draft.name = 'Requested name';
    service.save.and.returnValue(throwError(() => new Error('Invalid VIP source acknowledgement')));
    service.list.and.returnValue(of([source({ name: 'Requested name', version: 4 })])); component.save();
    expect(component.reviewRequired).toBeTrue(); expect(component.latest?.version).toBe(4);
    expect(component.draft.name).toBe('Requested name'); expect(service.save).toHaveBeenCalledTimes(1);
    component.useSaved(); expect(component.selected?.version).toBe(4); expect(component.canWrite).toBeTrue();
  });

  it('disables the complete saved source while retaining stale game IDs and ignoring unsaved edits', () => {
    const { fixture, component, service } = setup({ channels: throwError(() => new Error('No public catalogue configured')) });
    const original = source(); component.select(original); component.draft.name = 'Uncommitted name';
    component.draft.windows = [{ dayOfWeek: 6, startsAt: '23:00', durationMinutes: 30, gameId: null }];
    const pending = new Subject<VipSource>(); service.save.and.returnValue(pending);
    component.disable(); expect(service.save).not.toHaveBeenCalled();
    component.disableConfirmation = true; component.disable();
    expect(service.save.calls.mostRecent().args[0]).toEqual({ ...original, enabled: false });
    expect(original.enabled).toBeTrue(); expect(component.disableConfirmation).toBeFalse();
    pending.error(httpError(400)); fixture.detectChanges();
    expect(component.draft.windows[0].gameId).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('Game 7 (saved; not in current options)');
    expect(component.error).not.toContain('Private upstream'); expect(service.list).toHaveBeenCalledTimes(1);
  });

  it('clears previously loaded game choices on reload failure while retaining the selected window game ID', () => {
    const { fixture, component, service } = setup({ channels: of([
      { gameId: 7, name: 'Street Fighter 6' }, { gameId: 8, name: 'Previously available game' }
    ]) });
    component.select(source()); fixture.detectChanges();
    expect(component.channelsLoaded).toBeTrue(); expect(component.hasChannel(8)).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Previously available game');
    service.channels.and.returnValue(throwError(() => httpError(503)));
    component.loadChannels(); fixture.detectChanges();
    expect(component.channels).toEqual([]); expect(component.channelsLoaded).toBeFalse();
    expect(component.channelsBusy).toBeFalse(); expect(component.channelsError).toContain('Game options are unavailable');
    expect(component.draft.windows[0].gameId).toBe(7); expect(component.selected?.windows[0].gameId).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('Game 7 (saved; not in current options)');
    expect(fixture.nativeElement.textContent).not.toContain('Previously available game');
    expect(service.save).not.toHaveBeenCalled();
  });

  it('prevents changing the key of an existing source', () => {
    const { component, service } = setup(); component.select(source()); component.draft.key = 'replacement-key';
    component.save(); expect(service.save).not.toHaveBeenCalled(); expect(component.error).toContain('key cannot be changed');
  });
});
