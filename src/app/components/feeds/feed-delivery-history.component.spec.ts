import { signal } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { NEVER, Observable, of, Subject } from 'rxjs';
import { FeedDeliveryHistoryComponent } from './feed-delivery-history.component';
import { FeedsService } from '../../services/feeds.service';
import { AccountIdentity, UserService } from '../../services/user.service';
import { FeedDelivery } from '../../services/feeds.models';
import { testSubscription } from './feeds.test-data';

const admin: AccountIdentity = { userId: 1, playerId: 10, userName: 'Administrator', isAdmin: true };
function delivery(status = 'Sent', id = status): FeedDelivery {
  return { id, feedId: testSubscription.feedId, subscriptionId: testSubscription.id, status, attempts: 1,
    scheduledFor: '2026-11-27T18:00:00Z', completedAt: status === 'Sent' ? '2026-11-27T18:01:00Z' : null,
    messageId: null, outcome: null };
}
function setup(account: AccountIdentity | null = admin, ready = true, response: Observable<FeedDelivery[]> = of([])) {
  const feeds = jasmine.createSpyObj<FeedsService>('feeds', ['getDeliveries']);
  feeds.getDeliveries.and.returnValue(response);
  const users = { account: signal(account), ready: signal(ready) };
  TestBed.configureTestingModule({ imports: [FeedDeliveryHistoryComponent], providers: [
    { provide: FeedsService, useValue: feeds }, { provide: UserService, useValue: users }
  ] });
  const fixture = TestBed.createComponent(FeedDeliveryHistoryComponent);
  fixture.componentRef.setInput('subscription', testSubscription); fixture.detectChanges();
  return { feeds, users, fixture, component: fixture.componentInstance };
}

describe('Administrator-only feed delivery history', () => {
  for (const state of [
    { name: 'signed-out users', account: null, ready: true },
    { name: 'ordinary members', account: { ...admin, isAdmin: false }, ready: true },
    { name: 'unresolved sessions', account: admin, ready: false }
  ]) {
    it(`does not render or request history for ${state.name}`, () => {
      const { component, fixture, feeds } = setup(state.account, state.ready);
      component.loadHistory(); fixture.detectChanges();
      expect(feeds.getDeliveries).not.toHaveBeenCalled(); expect(fixture.nativeElement.textContent.trim()).toBe('');
      expect(component.history).toEqual([]);
    });
  }
  it('waits for session readiness before reading the administrator subscription', () => {
    const { users, feeds, fixture } = setup(admin, false);
    expect(feeds.getDeliveries).not.toHaveBeenCalled(); users.ready.set(true); fixture.detectChanges();
    expect(feeds.getDeliveries).toHaveBeenCalledOnceWith(testSubscription.id);
    expect(fixture.nativeElement.textContent).toContain('Delivery history');
  });
  it('renders confirmed, ambiguous and future states without inventing a send action or ETA', () => {
    const { fixture, component } = setup(admin, true, of(['Pending', 'Sent', 'Failed', 'Unknown', 'Future'].map(status => delivery(status))));
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Administrator view'); expect(text).toContain('may already be in Discord');
    expect(text).toContain('unfamiliar delivery state'); expect(text).toContain('Last confirmed send');
    expect(text).toContain('Latest 50 deliveries'); expect(text).not.toContain('Send now');
    expect(component.lastSent?.toISOString()).toBe('2026-11-27T18:01:00.000Z');
  });
  it('cancels pending reads and clears loaded history when the administrator role is lost', () => {
    const pending = new Subject<FeedDelivery[]>(), { users, feeds, fixture, component } = setup(admin, true, of([delivery()]));
    feeds.getDeliveries.and.returnValue(pending); component.loadHistory();
    expect(pending.observed).toBeTrue(); users.account.set({ ...admin, isAdmin: false });
    pending.next([delivery('Unknown')]); // A late response must not cross the identity/role boundary before change detection.
    expect(component.history[0].status).toBe('Sent'); fixture.detectChanges();
    expect(pending.observed).toBeFalse(); expect(component.history).toEqual([]); expect(component.loading).toBeFalse();
    component.loadHistory(); expect(feeds.getDeliveries).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });
  it('never carries an old account subscription into a different administrator account', () => {
    const pending = new Subject<FeedDelivery[]>(), { users, feeds, fixture, component } = setup(admin, true, pending);
    users.account.set({ ...admin, userId: 2, playerId: 20 }); fixture.detectChanges();
    expect(pending.observed).toBeFalse(); expect(component.history).toEqual([]);
    component.loadHistory(); expect(feeds.getDeliveries).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent.trim()).toBe('');
    feeds.getDeliveries.and.returnValue(of([delivery('Pending')]));
    const nextSubscription = { ...testSubscription, id: '33333333-3333-4333-8333-333333333333' };
    fixture.componentRef.setInput('subscription', nextSubscription); fixture.detectChanges();
    expect(feeds.getDeliveries.calls.mostRecent().args).toEqual([nextSubscription.id]);
    expect(component.history[0].status).toBe('Pending');
  });
  it('cancels and clears history while a session becomes unresolved or signed out', () => {
    const pending = new Subject<FeedDelivery[]>(), { users, feeds, fixture, component } = setup(admin, true, pending);
    users.ready.set(false); fixture.detectChanges(); expect(pending.observed).toBeFalse();
    expect(component.loading).toBeFalse(); expect(component.history).toEqual([]);
    users.account.set(null); users.ready.set(true); fixture.detectChanges();
    component.loadHistory(); expect(feeds.getDeliveries).toHaveBeenCalledTimes(1);
  });
  it('cancels the previous subscription read and refreshes on a new subscription/version input', () => {
    const pending = new Subject<FeedDelivery[]>(), { feeds, fixture, component } = setup(admin, true, pending);
    feeds.getDeliveries.and.returnValue(of([delivery('Pending')]));
    fixture.componentRef.setInput('subscription', { ...testSubscription, version: 2 }); fixture.detectChanges();
    expect(pending.observed).toBeFalse(); expect(feeds.getDeliveries).toHaveBeenCalledTimes(2);
    pending.next([delivery('Unknown')]); expect(component.history[0].status).toBe('Pending');
    fixture.componentRef.setInput('subscription', { ...testSubscription, id: '33333333-3333-4333-8333-333333333333' }); fixture.detectChanges();
    expect(feeds.getDeliveries.calls.mostRecent().args).toEqual(['33333333-3333-4333-8333-333333333333']);
  });
  it('cancels outstanding history requests when destroyed', () => {
    const pending = new Subject<FeedDelivery[]>(), { fixture, component } = setup(admin, true, pending);
    fixture.destroy(); expect(pending.observed).toBeFalse(); expect(component.history).toEqual([]); expect(component.loading).toBeFalse();
  });
  it('blocks duplicate refreshes and recovers only after an explicit retry', () => {
    const pending = new Subject<FeedDelivery[]>(), { feeds, fixture, component } = setup(admin, true, pending);
    component.loadHistory(); expect(feeds.getDeliveries).toHaveBeenCalledTimes(1);
    pending.error(new HttpErrorResponse({ status: 503 })); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('No deliveries yet');
    feeds.getDeliveries.and.returnValue(of([])); component.loadHistory(); fixture.detectChanges();
    expect(feeds.getDeliveries).toHaveBeenCalledTimes(2); expect(component.error).toBe('');
    expect(fixture.nativeElement.textContent).toContain('No deliveries yet');
  });
  it('bounds history loading to fifteen seconds without automatic polling', fakeAsync(() => {
    const { feeds, fixture, component } = setup(admin, true, NEVER); tick(15_000); fixture.detectChanges();
    expect(component.loading).toBeFalse(); expect(component.error).not.toBe('');
    tick(30_000); expect(feeds.getDeliveries).toHaveBeenCalledTimes(1);
  }));
});
