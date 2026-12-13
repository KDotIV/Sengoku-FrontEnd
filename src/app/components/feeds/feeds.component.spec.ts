import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { FeedsComponent } from './feeds.component';
import { UserService, AccountIdentity } from '../../services/user.service';
import { FeedsService } from '../../services/feeds.service';
import { feedOptions, testFeed, testPreview, testSubscription } from './feeds.test-data';
import { EventFeedSubscription } from '../../services/feeds.models';

describe('Feeds screen', () => {
  function setup(signedIn = true) {
    const users = { account: signal<AccountIdentity | null>(signedIn ? { userId: 1, playerId: 2, userName: 'Local', isAdmin: false } : null), ready: signal(true) };
    const feeds = jasmine.createSpyObj<FeedsService>('feeds', ['getOptions', 'listDefinitions', 'listSubscriptions', 'subscribe', 'preview', 'getSubscription', 'getDeliveries']);
    feeds.getOptions.and.returnValue(of(feedOptions));
    feeds.listDefinitions.and.returnValue(of([testFeed]));
    feeds.listSubscriptions.and.returnValue(of([]));
    feeds.preview.and.returnValue(of(testPreview));
    feeds.subscribe.and.returnValue(of(testSubscription));
    feeds.getSubscription.and.returnValue(of(testSubscription));
    feeds.getDeliveries.and.returnValue(of([]));
    TestBed.configureTestingModule({ imports: [FeedsComponent], providers: [provideRouter([]), { provide: UserService, useValue: users }, { provide: FeedsService, useValue: feeds }] });
    const fixture = TestBed.createComponent(FeedsComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, feeds, users };
  }
  it('guards rapid manual reloads without blocking an account change', fakeAsync(() => {
    const { fixture, component, feeds, users } = setup();
    component.reload();
    tick(399);
    component.reload();
    expect(feeds.listSubscriptions).toHaveBeenCalledTimes(2);
    tick(1);
    component.reload();
    expect(feeds.listSubscriptions).toHaveBeenCalledTimes(3);
    users.account.set({ ...users.account()!, userId: 8 });
    fixture.detectChanges();
    expect(feeds.listSubscriptions).toHaveBeenCalledTimes(4);
    expect(component.reloadCooldown.active).toBeFalse();
    fixture.destroy();
  }));
  it('requires sign-in and never requests protected feeds anonymously', () => {
    const { fixture, feeds } = setup(false);
    expect(fixture.nativeElement.textContent).toContain('Sign in to Event Feeds');
    expect(feeds.getOptions).not.toHaveBeenCalled();
  });
  it('defaults to Discord webhook setup and offers honest planned channels without calling unsupported APIs', () => {
    const { fixture, component, feeds } = setup();
    component.select(testFeed); fixture.detectChanges();
    expect(component.channel).toBe('discord');
    expect(fixture.nativeElement.textContent).toContain('Subscribe with Discord');
    component.channel = 'email'; fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Excel (.xlsx)');
    expect(fixture.nativeElement.querySelector('input[type=email]').disabled).toBeTrue();
    component.subscribe();
    expect(feeds.subscribe).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('cannot send updates yet');
  });
  it('clears the setup prompt when a subscription becomes connected', () => {
    const { component } = setup();
    component.select(testFeed); component.subscribe();
    expect(component.notice).toContain('Connect a Discord webhook');
    component.updateSubscription({ ...testSubscription, connectionStatus: 'Connected', version: 2 });
    expect(component.notice).toBe('');
  });
  it('filters using catalogue game IDs and distinguishes empty subscriptions', () => {
    const { fixture, component } = setup();
    component.query = 'unmatched'; expect(component.visibleDefinitions).toEqual([]);
    component.query = ''; component.gameId = '33945'; expect(component.visibleDefinitions.length).toBe(1);
    component.view = 'subscriptions'; fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No subscriptions yet');
  });
  it('opens a dedicated detail view and returns to the same filtered subscription list', () => {
    const { fixture, component } = setup();
    component.subscriptions = [testSubscription];
    component.view = 'subscriptions'; component.query = testSubscription.name; component.gameId = '33945';
    component.selectSubscription(testSubscription); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.filters')).toBeNull();
    expect(fixture.nativeElement.querySelector('.feed-list')).toBeNull();
    expect(fixture.nativeElement.querySelector('.detail-grid [aria-label="Selected feed"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.detail-grid app-feed-subscription')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Back to my subscriptions');
    component.backToFeeds(); fixture.detectChanges();
    expect(component.selected).toBeNull(); expect(component.view).toBe('subscriptions');
    expect(component.query).toBe(testSubscription.name); expect(component.gameId).toBe('33945');
    expect(fixture.nativeElement.querySelector('.feed-list')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-feed-subscription')).toBeNull();
  });
  it('keeps delivery history out of regular sessions while keeping subscription policy visible', () => {
    const { fixture, component, feeds } = setup();
    component.subscriptions = [testSubscription]; component.select(testFeed); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Your Discord subscription');
    expect(fixture.nativeElement.querySelector('.cooldown-policy')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-feed-delivery-history')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Delivery history');
    expect(feeds.getDeliveries).not.toHaveBeenCalled();
  });
  it('renders admin history after the upcoming events and clears it on role loss', () => {
    const { fixture, component, feeds, users } = setup();
    feeds.listSubscriptions.and.returnValue(of([testSubscription]));
    users.account.set({ userId: 1, playerId: 2, userName: 'Local', isAdmin: true }); fixture.detectChanges();
    component.select(testFeed); fixture.detectChanges();
    const detail = fixture.nativeElement.querySelector('.detail-view');
    expect(detail.lastElementChild.tagName.toLowerCase()).toBe('app-feed-delivery-history');
    expect(detail.querySelector('app-feed-preview')).not.toBeNull();
    const historyCalls = feeds.getDeliveries.calls.count(); expect(historyCalls).toBeGreaterThan(0);
    users.account.set({ userId: 1, playerId: 2, userName: 'Local', isAdmin: false }); fixture.detectChanges();
    expect(component.selected).toBeNull(); expect(fixture.nativeElement.querySelector('app-feed-delivery-history')).toBeNull();
    component.select(testFeed); fixture.detectChanges();
    expect(feeds.getDeliveries.calls.count()).toBe(historyCalls);
  });
  it('prevents duplicate subscription submits and re-reads after a lost response', () => {
    const { component, feeds } = setup();
    const pending = new Subject<EventFeedSubscription>();
    feeds.subscribe.and.returnValue(pending);
    feeds.listSubscriptions.and.returnValue(of([testSubscription]));
    component.select(testFeed); component.subscribe(); component.subscribe();
    expect(feeds.subscribe).toHaveBeenCalledTimes(1);
    pending.error(new HttpErrorResponse({ status: 0 }));
    expect(component.currentSubscription?.id).toBe(testSubscription.id);
    expect(component.subscribing).toBeFalse();
    expect(feeds.subscribe).toHaveBeenCalledTimes(1);
  });
  it('blocks retry when subscription recovery fails, then reloads explicitly', () => {
    const { component, feeds } = setup();
    feeds.subscribe.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    feeds.listSubscriptions.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.select(testFeed); component.subscribe(); component.subscribe();
    expect(component.recoveryRequired).toBeTrue();
    expect(feeds.subscribe).toHaveBeenCalledTimes(1);
    feeds.listSubscriptions.and.returnValue(of([])); component.reload();
    expect(component.recoveryRequired).toBeFalse();
  });
  it('clears protected views and cancels pending mutations when the account changes', () => {
    const { component, feeds, users, fixture } = setup();
    const pending = new Subject<EventFeedSubscription>();
    feeds.subscribe.and.returnValue(pending);
    component.select(testFeed); component.subscribe();
    users.account.set(null); fixture.detectChanges();
    expect(pending.observed).toBeFalse();
    expect(component.selected).toBeNull();
    expect(component.subscriptions).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain(testFeed.name);
  });
  it('keeps subscriptions manageable when their definition is unavailable', () => {
    const { component } = setup();
    component.definitions = [];
    component.subscriptions = [testSubscription];
    component.selectSubscription(testSubscription);
    expect(component.selected?.id).toBe(testFeed.id);
    component.removed(testSubscription.id);
    expect(component.subscriptions).toEqual([]);
    expect(component.selected).toBeNull();
  });
});
