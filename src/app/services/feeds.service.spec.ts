import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment-api';
import { FeedsService } from './feeds.service';
import { CreateEventFeedRequest, EventFeedFilter } from './feeds.models';
import { UserService } from './user.service';

describe('Event feed HTTP contracts', () => {
  let feeds: FeedsService;
  let http: HttpTestingController;
  const base = environment.apiUrl + '/event-feeds';
  const feedId = '11111111-1111-4111-8111-111111111111';
  const subscriptionId = '22222222-2222-4222-8222-222222222222';
  const filter: EventFeedFilter = { gameIds: [33945, 48548], regionIds: ['southeast'], attendance: 'InPerson',
    lookAheadDays: 14, minimumEntrants: 0, registrationOpenOnly: true, maxEvents: 5 };
  const draft: CreateEventFeedRequest = { name: 'Anime events', providers: ['Discord'], filter, schedule: { mode: 'OnInsert' }, enabled: true };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    feeds = TestBed.inject(FeedsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses shared labels without adding games the backend did not enable', () => {
    feeds.getOptions().subscribe(options => {
      expect(options.games).toEqual([{ id: 17, name: 'Tekken 7' }, { id: 999, name: 'Future game' }]);
    });
    http.expectOne(base + '/options').flush({ games: [{ id: 17, name: 'TEKKEN7' }, { id: 999, name: 'Future game' }] });
  });
  function csrf(): void {
    const request = http.expectOne(environment.apiUrl + '/user/Csrf');
    expect(request.request.withCredentials).toBeTrue();
    request.flush({ requestToken: 'feed-token' });
  }

  it('loads the protected catalogue and preserves capability flags', () => {
    feeds.getOptions().subscribe(options => {
      expect(options.discordConnectionAvailable).toBeFalse();
      expect(options.deliveryEnabled).toBeTrue();
    });
    const options = http.expectOne(base + '/options');
    expect(options.request.withCredentials).toBeTrue();
    options.flush({ games: [{ id: 33945, name: 'Guilty Gear Strive' }], regions: [], schedules: [],
      supportedProviders: ['Discord'], discordConnectionAvailable: false, discordWebhookConnectionAvailable: true, deliveryEnabled: true });
    feeds.listDefinitions().subscribe();
    feeds.getDefinition(feedId).subscribe();
    for (const path of [base, `${base}/${feedId}`]) {
      const request = http.expectOne(path);
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBeTrue();
      request.flush(path === base ? [] : { ...draft, id: feedId, version: 3, createdByUserId: 1 });
    }
  });

  it('uses explicit enabled state, definition versions, PUT, and DELETE', () => {
    feeds.createDefinition(draft).subscribe();
    csrf();
    const create = http.expectOne(base + '/create');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(draft);
    expect(create.request.body.expectedVersion).toBeUndefined();
    expect(create.request.headers.get('X-CSRF-TOKEN')).toBe('feed-token');
    create.flush({ ...draft, id: feedId, version: 3, createdByUserId: 1 }, { status: 201, statusText: 'Created' });
    feeds.updateDefinition(feedId, { ...draft, enabled: false, expectedVersion: 3 }).subscribe();
    const update = http.expectOne(`${base}/${feedId}`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body.expectedVersion).toBe(3);
    expect(update.request.body.enabled).toBeFalse();
    update.flush({ ...draft, enabled: false, version: 4 });
    feeds.deleteDefinition(feedId).subscribe();
    const remove = http.expectOne(`${base}/${feedId}`);
    expect(remove.request.method).toBe('DELETE');
    expect(remove.request.headers.get('X-CSRF-TOKEN')).toBe('feed-token');
    remove.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('preserves cooldown request semantics and returns effective definition/subscription values', () => {
    for (const cooldownHours of [undefined, null, 0, 1, 168]) {
      const request = cooldownHours === undefined ? draft : { ...draft, cooldownHours };
      feeds.createDefinition(request).subscribe(saved => expect(saved.cooldownHours).toBe(cooldownHours ?? 5));
      if (cooldownHours === undefined) csrf();
      const create = http.expectOne(base + '/create');
      expect(create.request.body.cooldownHours).toBe(cooldownHours);
      expect(create.request.withCredentials).toBeTrue();
      expect(create.request.headers.get('X-CSRF-TOKEN')).toBe('feed-token');
      create.flush({ ...draft, id: feedId, version: 1, cooldownHours: cooldownHours ?? 5 });
      feeds.updateDefinition(feedId, { ...request, expectedVersion: 1 }).subscribe(saved => expect(saved.cooldownHours).toBe(cooldownHours ?? 24));
      const update = http.expectOne(base + '/' + feedId);
      expect(update.request.body.cooldownHours).toBe(cooldownHours);
      expect(update.request.body.expectedVersion).toBe(1);
      expect(update.request.headers.get('X-CSRF-TOKEN')).toBe('feed-token');
      update.flush({ ...draft, id: feedId, version: 2, cooldownHours: cooldownHours ?? 24 });
    }
    feeds.getSubscription(subscriptionId).subscribe(saved => expect(saved.cooldownHours).toBe(0));
    http.expectOne(base + '/subscriptions/' + subscriptionId).flush({ id: subscriptionId, cooldownHours: 0 });
    feeds.listSubscriptions().subscribe(saved => expect(saved[0].cooldownHours).toBe(168));
    http.expectOne(base + '/subscriptions').flush([{ id: subscriptionId, cooldownHours: 168 }]);
  });

  it('posts preview filters directly with CSRF and preserves bracket nulls and wire timestamps', () => {
    feeds.preview(filter).subscribe(preview => {
      expect(preview.hasMore).toBeTrue();
      expect(preview.events[0].brackets[0].startTimeUtc).toBeNull();
      expect(preview.events[0].brackets[0].entrants).toBeNull();
      expect(preview.generatedAtUtc).toBe('2026-11-27T13:00:00-05:00');
    });
    csrf();
    const request = http.expectOne(base + '/preview');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(filter);
    expect(request.request.headers.get('X-CSRF-TOKEN')).toBe('feed-token');
    request.flush({ events: [{ brackets: [{ startTimeUtc: null, entrants: null }] }], hasMore: true, generatedAtUtc: '2026-11-27T13:00:00-05:00' });
  });

  it('uses the feed ID to subscribe and subscription ID for connection, history and unsubscribe', () => {
    feeds.subscribe(feedId).subscribe();
    csrf();
    const subscribe = http.expectOne(`${base}/${feedId}/subscriptions`);
    expect(subscribe.request.body).toEqual({ provider: 'Discord' });
    subscribe.flush({ id: subscriptionId, feedId, version: 9 });
    feeds.connectDiscord(subscriptionId).subscribe();
    const oauth = http.expectOne(`${base}/subscriptions/${subscriptionId}/discord/connect`);
    expect(oauth.request.headers.get('X-CSRF-TOKEN')).toBe('feed-token');
    oauth.flush({ authorizationUrl: 'https://discord.com/oauth2/authorize' });
    feeds.listSubscriptions().subscribe();
    feeds.getSubscription(subscriptionId).subscribe();
    feeds.getDeliveries(subscriptionId).subscribe(history => expect(history[0].status).toBe('FutureStatus'));
    for (const suffix of ['/subscriptions', `/subscriptions/${subscriptionId}`, `/subscriptions/${subscriptionId}/deliveries`]) {
      const request = http.expectOne(base + suffix);
      expect(request.request.withCredentials).toBeTrue();
      request.flush(suffix.endsWith('/deliveries') ? [{ status: 'FutureStatus' }] : []);
    }
    feeds.unsubscribe(subscriptionId).subscribe();
    const remove = http.expectOne(`${base}/subscriptions/${subscriptionId}`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('passes subscription concurrency for webhook attachment and never replays ambiguous success', () => {
    const request = { feedId, webhookUrl: 'https://discord.com/api/webhooks/local/test', expectedVersion: 9 };
    feeds.connectWebhook(request).subscribe({ error: () => {} });
    csrf();
    const connection = http.expectOne(base + '/discord/webhook');
    expect(connection.request.body).toEqual(request);
    connection.error(new ProgressEvent('error'));
    http.expectNone(base + '/discord/webhook');
    http.expectNone(`${base}/${feedId}/subscriptions`);
  });

  it('uses calendar version rather than definition expectedVersion and returns only the saved ID', () => {
    const edition = { name: 'Local Major', gameIds: [33945], startsAt: '2026-12-01T10:00:00-05:00', online: true, active: true };
    feeds.listMajorCalendar().subscribe();
    http.expectOne(base + '/major-calendar').flush([]);
    feeds.createMajorCalendarEdition(edition).subscribe(saved => expect(saved).toEqual({ id: 7 }));
    csrf();
    http.expectOne(base + '/major-calendar').flush({ id: 7 });
    feeds.updateMajorCalendarEdition(7, { ...edition, active: false, version: 4 }).subscribe();
    const update = http.expectOne(base + '/major-calendar/7');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body.version).toBe(4);
    expect(update.request.body.expectedVersion).toBeUndefined();
    update.flush({ id: 7 });
  });

  it('rejects league numbers and malformed identifiers before sending any request', () => {
    expect(() => feeds.getDefinition('12')).toThrowError(/League IDs/);
    expect(() => feeds.unsubscribe('../subscriptions')).toThrow();
    expect(() => feeds.getDeliveries('00000000-0000-0000-0000-000000000000')).toThrow();
    expect(() => feeds.updateMajorCalendarEdition(-1, {} as never)).toThrow();
  });

  it('clears expired sessions and passes 409 through without overwriting the caller draft or retrying', () => {
    const users = TestBed.inject(UserService);
    users.account.set({ userId: 1, playerId: 2, userName: 'Local', isAdmin: false });
    feeds.listSubscriptions().subscribe({ error: () => {} });
    http.expectOne(base + '/subscriptions').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(users.account()).toBeNull();
    const edit = { ...draft, expectedVersion: 3 };
    feeds.updateDefinition(feedId, edit).subscribe({ error: error => expect(error.status).toBe(409) });
    csrf();
    http.expectOne(`${base}/${feedId}`).flush({ response: 'The feed changed.' }, { status: 409, statusText: 'Conflict' });
    expect(edit.expectedVersion).toBe(3);
    http.expectNone(`${base}/${feedId}`);
  });
});
