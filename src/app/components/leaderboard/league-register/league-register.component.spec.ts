import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { LeagueRegisterComponent } from './league-register.component';
import { LeagueService, LeagueRegistration } from '../../../services/league.service';
import { AccountIdentity, StartggLinkStatus, UserService } from '../../../services/user.service';

describe('League registration identity and recovery', () => {
  function setup() {
    const account = { userId: 1, playerId: 42, userName: 'Newcomer', isAdmin: false };
    const link = { userId: 1, playerId: 42, startggUserId: 9001, startggPlayerId: 9002, slug: 'user/newcomer', verifiedAt: '2026-11-27' };
    const users = {
      account: signal<AccountIdentity | null>(account), ready: signal(true), startgg: signal<StartggLinkStatus | null>({ enabled: true, link }),
      previewStartggProfile: jasmine.createSpy().and.returnValue(of({ data: { playerId: 0, localPlayerId: null, startggPlayerId: 9002, playerName: 'Newcomer' }, response: 'Found' })),
      loadStartggLink: jasmine.createSpy().and.returnValue(of({ enabled: true, link }))
    };
    const leagues = {
      getLeagueById: jasmine.createSpy().and.returnValue(of({ leagueId: 71, leagueName: 'League', isActive: true })),
      registration: jasmine.createSpy().and.returnValue(of({ leagueId: 71, playerId: 42, registered: false })),
      register: jasmine.createSpy().and.returnValue(of({ leagueId: 71, playerId: 42, registered: true }))
    };
    const params = new BehaviorSubject(convertToParamMap({ leagueId: '71' }));
    TestBed.configureTestingModule({ imports: [LeagueRegisterComponent], providers: [provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: params } }, { provide: UserService, useValue: users }, { provide: LeagueService, useValue: leagues }] });
    const fixture = TestBed.createComponent(LeagueRegisterComponent); fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, users, leagues, params, link, account };
  }
  it('accepts a preview without a local player and joins only with the verified account', () => {
    const { component, users, leagues } = setup();
    users.startgg.set({ enabled: true, link: null });
    component.profileSlug = 'user/newcomer'; component.previewProfile();
    expect(component.preview?.localPlayerId).toBeNull(); expect(component.previewError).toBe('');
    component.register(); expect(leagues.register).not.toHaveBeenCalled();
  });
  it('uses the newly adopted local identity and never the external ID', () => {
    const { component, fixture, users, leagues, account, link } = setup();
    users.account.set({ ...account, playerId: 99 }); users.startgg.set({ enabled: true, link: { ...link, playerId: 99 } });
    leagues.registration.and.returnValue(of({ leagueId: 71, playerId: 99, registered: false }));
    leagues.register.and.returnValue(of({ leagueId: 71, playerId: 99, registered: true }));
    fixture.detectChanges(); component.profileSlug = 'user/newcomer'; component.previewProfile(); component.register();
    expect(leagues.register).toHaveBeenCalledOnceWith(71); expect(component.membership?.playerId).toBe(99);
  });
  it('blocks a mismatched preview and clears it when the slug changes', () => {
    const { component } = setup();
    component.profileSlug = 'user/newcomer'; component.previewProfile();
    component.preview = { ...component.preview!, startggPlayerId: 123 };
    expect(component.canRegister).toBeFalse(); component.clearPreview(); expect(component.canRegister).toBeTrue();
  });
  it('prevents duplicate writes and reconciles a lost response before explicit retry', () => {
    const { component, leagues } = setup(); const pending = new Subject<LeagueRegistration>();
    leagues.register.and.returnValue(pending); component.register(); component.register();
    expect(leagues.register).toHaveBeenCalledTimes(1);
    pending.error(new HttpErrorResponse({ status: 0 })); component.register();
    expect(component.needsReview).toBeTrue(); expect(leagues.register).toHaveBeenCalledTimes(1);
    leagues.registration.and.returnValue(of({ leagueId: 71, playerId: 42, registered: true })); component.checkRegistration();
    expect(component.membership?.registered).toBeTrue(); expect(leagues.register).toHaveBeenCalledTimes(1);
  });
  it('cancels stale account and route responses and does not carry membership to another league', () => {
    const { component, fixture, users, leagues, params } = setup(); const pending = new Subject<LeagueRegistration>();
    leagues.register.and.returnValue(pending); component.register(); users.account.set(null); fixture.detectChanges();
    pending.next({ leagueId: 71, playerId: 42, registered: true }); expect(component.membership).toBeNull();
    params.next(convertToParamMap({ leagueId: '72' })); fixture.detectChanges(); expect(leagues.getLeagueById).toHaveBeenCalledWith(72);
  });
  it('fails closed for a missing league, failed membership read or inactive league', () => {
    const { component, leagues } = setup(); component.league = undefined; expect(component.canRegister).toBeFalse();
    component.league = { leagueId: 71, isActive: false } as any; expect(component.canRegister).toBeFalse();
    leagues.registration.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    component.checkRegistration(); expect(component.needsReview).toBeTrue(); expect(component.canRegister).toBeFalse();
  });
});
