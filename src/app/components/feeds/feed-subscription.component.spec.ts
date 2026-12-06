import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { delay, of, Subject, throwError } from 'rxjs';
import { FeedSubscriptionComponent } from './feed-subscription.component';
import { FeedsService } from '../../services/feeds.service';
import { EventFeedSubscription } from '../../services/feeds.models';
import { feedOptions, testSubscription } from './feeds.test-data';

describe('Discord subscription management', () => {
  const connected = { ...testSubscription, connectionStatus: 'Connected', enabled: true, version: 2, discordGuildId: '123456789012345678', discordChannelId: '234567890123456789' };
  function setup(oauth = false, initial = testSubscription) {
    const feeds = jasmine.createSpyObj<FeedsService>('feeds', ['getSubscription', 'getDeliveries', 'connectWebhook', 'connectDiscord', 'unsubscribe']);
    feeds.getSubscription.and.returnValue(of(initial)); feeds.getDeliveries.and.returnValue(of([]));
    feeds.connectWebhook.and.returnValue(of(connected));
    feeds.connectDiscord.and.returnValue(of({ authorizationUrl: 'https://discord.com/oauth2/authorize?state=test' }));
    feeds.unsubscribe.and.returnValue(of(undefined));
    TestBed.configureTestingModule({ imports: [FeedSubscriptionComponent], providers: [{ provide: FeedsService, useValue: feeds }] });
    const fixture = TestBed.createComponent(FeedSubscriptionComponent);
    fixture.componentRef.setInput('subscription', initial);
    fixture.componentRef.setInput('options', { ...feedOptions, discordConnectionAvailable: oauth });
    fixture.detectChanges();
    const popup = { closed: false, opener: {}, location: { href: '' }, close: jasmine.createSpy() };
    popup.close.and.callFake(() => popup.closed = true);
    return { fixture, component: fixture.componentInstance, feeds, popup };
  }
  it('puts webhooks first and hides unavailable OAuth', () => {
    const { fixture, component, feeds } = setup();
    expect(fixture.nativeElement.textContent).toContain('Connect a Discord webhook');
    expect(fixture.nativeElement.textContent).not.toContain('Connect through Discord');
    const open = spyOn(window, 'open'); component.connectOAuth();
    expect(open).not.toHaveBeenCalled(); expect(feeds.connectDiscord).not.toHaveBeenCalled();
  });
  it('clears secrets immediately, blocks duplicates and uses the subscription version', () => {
    const { component, feeds } = setup();
    const pending = new Subject<EventFeedSubscription>();
    feeds.connectWebhook.and.returnValue(pending);
    component.webhookUrl = 'https://discord.com/api/webhooks/test/secret';
    component.connectWebhook(); component.connectWebhook();
    expect(component.webhookUrl).toBe('');
    expect(feeds.connectWebhook).toHaveBeenCalledOnceWith({ feedId: testSubscription.feedId, webhookUrl: 'https://discord.com/api/webhooks/test/secret', expectedVersion: 1 });
    pending.next(connected); pending.complete();
    expect(component.current.version).toBe(2); expect(component.busy).toBe('');
  });
  it('re-reads partial success without replaying the webhook connection', () => {
    const { component, feeds } = setup();
    feeds.connectWebhook.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    feeds.getSubscription.and.returnValue(of(connected));
    component.webhookUrl = 'secret'; component.connectWebhook();
    expect(component.current.connectionStatus).toBe('Connected');
    expect(component.webhookUrl).toBe(''); expect(component.recoveryRequired).toBeFalse();
    expect(feeds.connectWebhook).toHaveBeenCalledTimes(1);
    expect(component.message).toContain('Review the destination');
  });
  it('blocks all changes after failed conflict recovery until an explicit refresh succeeds', () => {
    const { component, feeds } = setup();
    feeds.connectWebhook.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    feeds.getSubscription.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.webhookUrl = 'secret'; component.connectWebhook();
    expect(component.canWrite).toBeFalse(); component.connectWebhook();
    expect(feeds.connectWebhook).toHaveBeenCalledTimes(1);
    feeds.getSubscription.and.returnValue(of(connected)); component.refresh();
    expect(component.canWrite).toBeTrue(); expect(component.current.version).toBe(2);
  });
  it('does not start OAuth when popups are blocked', () => {
    const { component, feeds } = setup(true);
    spyOn(window, 'open').and.returnValue(null); component.connectOAuth();
    expect(feeds.connectDiscord).not.toHaveBeenCalled(); expect(component.error).toContain('Allow popups');
  });
  it('does not mistake an already connected subscription for a new OAuth success', fakeAsync(() => {
    const { component, feeds, popup } = setup(true, connected);
    spyOn(window, 'open').and.returnValue(popup as unknown as Window);
    component.connectOAuth(); tick(0);
    expect(component.busy).toBe('oauth'); expect(popup.opener).toBeNull();
    feeds.getSubscription.and.returnValue(of({ ...connected, version: 3 })); tick(5000);
    expect(component.message).toBe('Discord connection confirmed.');
    expect(component.busy).toBe(''); expect(popup.closed).toBeTrue();
  }));
  it('handles closed OAuth windows and bounds polling to five minutes', fakeAsync(() => {
    const { component, feeds, popup } = setup(true);
    spyOn(window, 'open').and.returnValue(popup as unknown as Window);
    component.connectOAuth(); tick(0); popup.closed = true; tick(5000);
    expect(component.busy).toBe(''); expect(component.error).toContain('not confirmed');
    popup.closed = false; component.connectOAuth(); tick(300_000);
    expect(component.busy).toBe('');
    const reads = feeds.getSubscription.calls.count(); tick(15000);
    expect(feeds.getSubscription.calls.count()).toBe(reads);
  }));
  it('rejects unsafe authorization URLs and refreshes rather than replaying', () => {
    const { component, feeds, popup } = setup(true);
    spyOn(window, 'open').and.returnValue(popup as unknown as Window);
    feeds.connectDiscord.and.returnValue(of({ authorizationUrl: 'https://discord.com.evil.test/oauth2/authorize' }));
    component.connectOAuth();
    expect(popup.location.href).toBe(''); expect(popup.closed).toBeTrue();
    expect(component.error).toContain('not valid'); expect(feeds.connectDiscord).toHaveBeenCalledTimes(1);
  });
  it('ends OAuth polling after five minutes even when reads are slow', fakeAsync(() => {
    const { component, feeds, popup } = setup(true);
    spyOn(window, 'open').and.returnValue(popup as unknown as Window);
    feeds.getSubscription.and.returnValue(of(testSubscription).pipe(delay(9000)));
    component.connectOAuth(); tick(300_000);
    expect(popup.closed).toBeTrue();
    expect(component.busy).not.toBe('oauth');
    tick(15_000);
  }));
  it('cancels pending connections and clears secrets when destroyed', () => {
    const { component, feeds, fixture } = setup();
    const pending = new Subject<EventFeedSubscription>(); feeds.connectWebhook.and.returnValue(pending);
    component.webhookUrl = 'secret'; component.connectWebhook(); fixture.destroy();
    expect(pending.observed).toBeFalse(); expect(component.webhookUrl).toBe('');
  });
  it('shows ambiguous, disabled, pending and unfamiliar states without inventing an ETA or retry action', () => {
    const { component, fixture } = setup(false, { ...connected, enabled: false, cooldownHours: 12 });
    component.history = ['Pending', 'Sent', 'Failed', 'Unknown', 'Future'].map((status, i) => ({ id: String(i), feedId: testSubscription.feedId,
      subscriptionId: testSubscription.id, status, attempts: 1, scheduledFor: '2026-11-27T18:00:00Z', completedAt: status === 'Sent' ? '2026-11-27T18:00:00Z' : null, messageId: null, outcome: null }));
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Delivery paused'); expect(text).toContain('may already be in Discord');
    expect(text).toContain('12 hours apart'); expect(text).toContain('unfamiliar delivery state');
    expect(text).toContain('Last confirmed send'); expect(text).not.toContain('Send now');
  });

  for (const hours of [1, 5, 24, 168]) {
    it(`shows the returned ${hours}-hour minimum without inventing a send time`, () => {
      const { fixture } = setup(false, { ...testSubscription, cooldownHours: hours });
      const message = fixture.nativeElement.querySelector('.cooldown-policy').textContent;
      expect(message).toContain(`at least ${hours} ${hours === 1 ? 'hour' : 'hours'} apart`);
      expect(message).toContain('reconnecting does not reset this cooldown');
      expect(message).not.toContain('1 hours apart');
      expect(fixture.nativeElement.textContent).toContain('does not guarantee delivery');
    });
  }
  it('explains zero cooldown without promising immediate delivery', () => {
    const { fixture } = setup(false, { ...testSubscription, cooldownHours: 0 });
    const message = fixture.nativeElement.querySelector('.cooldown-policy').textContent;
    expect(message).toContain('No extra cooldown');
    expect(message).toContain('Scheduled checks and delivery retry delays still apply');
    expect(message).not.toContain('hours apart');
    expect(fixture.nativeElement.textContent).toContain('does not guarantee delivery');
  });
  for (const hours of [undefined, null, -1, 169, 0.5, NaN, Infinity, '5']) {
    it(`keeps missing or invalid cooldown ${String(hours)} unknown`, () => {
      const initial = { ...testSubscription, cooldownHours: hours } as EventFeedSubscription;
      const { fixture } = setup(false, initial);
      const message = fixture.nativeElement.querySelector('.cooldown-policy').textContent;
      expect(message).toContain('cooldown is unavailable');
      expect(message).not.toContain('hours apart');
      expect(message).not.toContain('No extra cooldown');
    });
  }
  it('updates policy text from the refreshed subscription rather than its original input', () => {
    const { fixture, component, feeds } = setup(false, { ...testSubscription, cooldownHours: 24 });
    feeds.getSubscription.and.returnValue(of({ ...testSubscription, cooldownHours: 0, version: 2 }));
    component.refresh(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cooldown-policy').textContent).toContain('No extra cooldown');
    expect(fixture.nativeElement.textContent).not.toContain('24 hours apart');
    expect(component.current.version).toBe(2);
    expect(feeds.connectWebhook).not.toHaveBeenCalled();
    expect(feeds.connectDiscord).not.toHaveBeenCalled();
  });
  it('requires explicit unsubscribe confirmation and uses the subscription ID', () => {
    const { component, feeds } = setup(); const removed = spyOn(component.removed, 'emit');
    component.unsubscribe(); expect(feeds.unsubscribe).not.toHaveBeenCalled();
    component.confirmUnsubscribe = true; component.unsubscribe();
    expect(feeds.unsubscribe).toHaveBeenCalledOnceWith(testSubscription.id);
    expect(removed).toHaveBeenCalledWith(testSubscription.id);
  });
  it('reconciles an ambiguous unsubscribe as removed only after a 404 read', () => {
    const { component, feeds } = setup(); const removed = spyOn(component.removed, 'emit');
    feeds.unsubscribe.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    feeds.getSubscription.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    component.confirmUnsubscribe = true; component.unsubscribe();
    expect(feeds.unsubscribe).toHaveBeenCalledTimes(1); expect(removed).toHaveBeenCalledWith(testSubscription.id);
  });
});
