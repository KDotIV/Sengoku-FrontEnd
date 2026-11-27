import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { UserService } from './user.service';
import { gameName } from '../shared/game-catalogue';
import {
  ConnectDiscordWebhookRequest, CreateEventFeedRequest, CreateMajorCalendarEdition,
  EventFeedDefinition, EventFeedFilter, EventFeedOptions, EventFeedPreview,
  EventFeedSubscription, FeedDelivery, MajorCalendarEdition,
  UpdateEventFeedRequest, UpdateMajorCalendarEdition
} from './feeds.models';

@Injectable({ providedIn: 'root' })
export class FeedsService {
  private readonly path = '/event-feeds';
  constructor(private readonly users: UserService) {}

  getOptions(): Observable<EventFeedOptions> {
    return this.users.authenticatedGet<EventFeedOptions>(`${this.path}/options`).pipe(map(options => ({
      ...options, games: options.games.map(game => ({ ...game, name: gameName(game.id, game.name) }))
    })));
  }
  listDefinitions(): Observable<EventFeedDefinition[]> {
    return this.users.authenticatedGet(this.path);
  }
  getDefinition(feedId: string): Observable<EventFeedDefinition> {
    return this.users.authenticatedGet(`${this.path}/${this.guid(feedId)}`);
  }
  createDefinition(request: CreateEventFeedRequest): Observable<EventFeedDefinition> {
    return this.users.protectedPost(`${this.path}/create`, request);
  }
  updateDefinition(feedId: string, request: UpdateEventFeedRequest): Observable<EventFeedDefinition> {
    return this.users.protectedPut(`${this.path}/${this.guid(feedId)}`, request);
  }
  deleteDefinition(feedId: string): Observable<void> {
    return this.users.protectedDelete(`${this.path}/${this.guid(feedId)}`);
  }
  preview(filter: EventFeedFilter): Observable<EventFeedPreview> {
    // POST accepts the filter itself, not a { filter } wrapper.
    return this.users.protectedPost(`${this.path}/preview`, filter);
  }
  subscribe(feedId: string): Observable<EventFeedSubscription> {
    return this.users.protectedPost(`${this.path}/${this.guid(feedId)}/subscriptions`, { provider: 'Discord' });
  }
  listSubscriptions(): Observable<EventFeedSubscription[]> {
    return this.users.authenticatedGet(`${this.path}/subscriptions`);
  }
  getSubscription(subscriptionId: string): Observable<EventFeedSubscription> {
    return this.users.authenticatedGet(`${this.path}/subscriptions/${this.guid(subscriptionId)}`);
  }
  unsubscribe(subscriptionId: string): Observable<void> {
    return this.users.protectedDelete(`${this.path}/subscriptions/${this.guid(subscriptionId)}`);
  }
  getDeliveries(subscriptionId: string): Observable<FeedDelivery[]> {
    return this.users.authenticatedGet(`${this.path}/subscriptions/${this.guid(subscriptionId)}/deliveries`);
  }
  connectDiscord(subscriptionId: string): Observable<{ authorizationUrl: string }> {
    return this.users.protectedPost(`${this.path}/subscriptions/${this.guid(subscriptionId)}/discord/connect`, {});
  }
  connectWebhook(request: ConnectDiscordWebhookRequest): Observable<EventFeedSubscription> {
    if (request.feedId !== undefined) this.guid(request.feedId);
    // Never cache, log, or automatically retry a destination secret.
    return this.users.protectedPost(`${this.path}/discord/webhook`, request);
  }
  listMajorCalendar(): Observable<MajorCalendarEdition[]> {
    return this.users.authenticatedGet(`${this.path}/major-calendar`);
  }
  createMajorCalendarEdition(request: CreateMajorCalendarEdition): Observable<{ id: number }> {
    return this.users.protectedPost(`${this.path}/major-calendar`, request);
  }
  updateMajorCalendarEdition(id: number, request: UpdateMajorCalendarEdition): Observable<{ id: number }> {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid calendar edition ID.');
    // Reload the list after saving to obtain the new version.
    return this.users.protectedPut(`${this.path}/major-calendar/${id}`, request);
  }
  private guid(id: string): string {
    if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id) || /^0{8}(?:-0{4}){3}-0{12}$/.test(id)) {
      throw new Error('Select a valid event feed or subscription. League IDs cannot be used as feed IDs.');
    }
    return id;
  }
}
