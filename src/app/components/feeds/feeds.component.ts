import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, Injector, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, finalize, forkJoin, timeout } from 'rxjs';
import { FeedsService } from '../../services/feeds.service';
import { UserService } from '../../services/user.service';
import { EventFeedDefinition, EventFeedOptions, EventFeedSubscription, FeedSchedule } from '../../services/feeds.models';
import { apiErrorMessage } from '../../shared/api-error';
import { ReadCooldown } from '../../shared/public-reads';
import { FEED_CHANNELS, FeedChannel } from './feed-channels';
import { FeedPreviewComponent } from './feed-preview.component';
import { FeedSubscriptionComponent } from './feed-subscription.component';
import { FeedGameBannerComponent } from './feed-game-banner.component';
import { FeedDeliveryHistoryComponent } from './feed-delivery-history.component';

export type FeedSummary = Pick<EventFeedDefinition, 'id' | 'name' | 'filter' | 'schedule' | 'enabled'>;

@Component({
  selector: 'app-feeds',
  imports: [FormsModule, RouterLink, FeedPreviewComponent, FeedSubscriptionComponent, FeedGameBannerComponent, FeedDeliveryHistoryComponent],
  templateUrl: './feeds.component.html',
  styleUrl: './feeds.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class FeedsComponent {
  readonly users = inject(UserService);
  private readonly feeds = inject(FeedsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  readonly channels = FEED_CHANNELS;
  options: EventFeedOptions | null = null;
  definitions: EventFeedDefinition[] = [];
  subscriptions: EventFeedSubscription[] = [];
  selected: FeedSummary | null = null;
  channel: FeedChannel = 'discord';
  view: 'catalogue' | 'subscriptions' = 'catalogue';
  query = '';
  gameId = '';
  loading = false;
  subscribing = false;
  error = '';
  actionError = '';
  notice = '';
  recoveryRequired = false;
  private requests = new Subscription();
  readonly reloadCooldown = new ReadCooldown();

  constructor() {
    effect(() => {
      const account = this.users.account();
      untracked(() => {
        this.requests.unsubscribe();
        this.reloadCooldown.reset();
        this.requests = new Subscription();
        this.loading = this.subscribing = false;
        this.selected = null;
        this.definitions = [];
        this.subscriptions = [];
        this.options = null;
        this.error = this.actionError = this.notice = '';
        this.query = this.gameId = '';
        this.channel = 'discord';
        this.recoveryRequired = false;
        this.view = 'catalogue';
        if (account) this.loadFeeds();
      });
    });
    this.destroyRef.onDestroy(() => { this.reloadCooldown.reset(); this.requests.unsubscribe(); });
  }

  reload(): void {
    if (!this.users.account() || this.loading || this.subscribing || this.reloadCooldown.active) return;
    this.reloadCooldown.start();
    this.loadFeeds();
  }

  private loadFeeds(): void {
    this.loading = true;
    this.error = '';
    this.requests.add(forkJoin({ options: this.feeds.getOptions(), definitions: this.feeds.listDefinitions(), subscriptions: this.feeds.listSubscriptions() })
      .pipe(timeout(30_000), finalize(() => this.loading = false)).subscribe({
        next: data => {
          this.options = data.options;
          this.definitions = data.definitions;
          this.subscriptions = data.subscriptions;
          this.recoveryRequired = false;
          if (this.selected) {
            const id = this.selected.id;
            const definition = this.definitions.find(feed => feed.id === id);
            const subscription = this.subscriptions.find(sub => sub.feedId === id);
            this.selected = definition ?? (subscription ? { ...subscription, id: subscription.feedId } : null);
          }
        },
        error: error => this.error = apiErrorMessage(error, 'Feeds could not be loaded. Please try again.', 'feed')
      }));
  }
  get visibleDefinitions(): EventFeedDefinition[] { return this.definitions.filter(feed => this.matches(feed)); }
  get visibleSubscriptions(): EventFeedSubscription[] { return this.subscriptions.filter(sub => this.matches(sub)); }
  private matches(feed: Pick<FeedSummary, 'name' | 'filter'>): boolean {
    return feed.name.toLowerCase().includes(this.query.trim().toLowerCase()) &&
      (!this.gameId || feed.filter.gameIds.includes(Number(this.gameId)));
  }
  get currentSubscription(): EventFeedSubscription | undefined {
    return this.subscriptions.find(sub => sub.feedId === this.selected?.id);
  }
  get discordAvailable(): boolean {
    return !!this.options?.supportedProviders.includes('Discord') &&
      !!(this.options.discordWebhookConnectionAvailable || this.options.discordConnectionAvailable);
  }
  select(feed: FeedSummary): void {
    if (this.subscribing) return;
    this.selected = feed;
    this.channel = 'discord';
    this.actionError = this.notice = '';
    afterNextRender(() => {
      if (this.selected?.id !== feed.id) return;
      this.host.nativeElement.querySelector<HTMLElement>('#selected-feed-title')?.focus({ preventScroll: true });
      this.host.nativeElement.scrollIntoView({ block: 'start' });
    }, { injector: this.injector });
  }
  backToFeeds(): void {
    if (this.subscribing) return;
    const id = this.selected?.id;
    this.selected = null;
    this.actionError = this.notice = '';
    this.channel = 'discord';
    afterNextRender(() => {
      if (this.selected || !this.users.account()) return;
      const button = [...this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[data-feed-id]')]
        .find(item => item.dataset['feedId'] === id);
      (button ?? this.host.nativeElement.querySelector<HTMLInputElement>('input[type=search]'))?.focus();
    }, { injector: this.injector });
  }
  selectSubscription(sub: EventFeedSubscription): void {
    this.select(this.definitions.find(feed => feed.id === sub.feedId) ?? { ...sub, id: sub.feedId });
  }
  subscribe(): void {
    if (this.channel !== 'discord' || !this.selected?.enabled || !this.discordAvailable || this.currentSubscription || this.subscribing || this.recoveryRequired) return;
    const feed = this.selected;
    this.subscribing = true;
    this.actionError = this.notice = '';
    this.requests.add(this.feeds.subscribe(feed.id).pipe(timeout(30_000)).subscribe({
      next: subscription => {
        this.updateSubscription(subscription);
        this.subscribing = false;
        this.notice = 'Subscription created. Connect a Discord webhook to receive updates.';
      },
      error: error => {
        this.actionError = apiErrorMessage(error, 'Subscription could not be confirmed.', 'feed');
        // A lost response may still have created the subscription. Read before retry.
        this.recoveryRequired = true;
        this.requests.add(this.feeds.listSubscriptions().pipe(timeout(15_000), finalize(() => this.subscribing = false)).subscribe({
          next: subscriptions => { this.subscriptions = subscriptions; this.recoveryRequired = false; },
          error: () => this.actionError += ' Reload feeds to check the current state before trying again.'
        }));
      }
    }));
  }
  updateSubscription(subscription: EventFeedSubscription): void {
    this.subscriptions = [...this.subscriptions.filter(sub => sub.id !== subscription.id), subscription];
    if (subscription.connectionStatus === 'Connected') this.notice = '';
  }
  removed(id: string): void {
    this.subscriptions = this.subscriptions.filter(sub => sub.id !== id);
    this.notice = 'Unsubscribed. The shared feed and Discord webhook are unchanged.';
    if (!this.definitions.some(feed => feed.id === this.selected?.id)) this.selected = null;
  }
  gameNames(ids: number[]): string {
    return ids.map(id => this.options?.games.find(game => game.id === id)?.name ?? `Game ${id}`).join(' · ');
  }
  regions(feed: Pick<FeedSummary, 'filter'>): string {
    if (feed.filter.attendance === 'Online') return 'Online';
    return [...feed.filter.regionIds.map(id => this.options?.regions.find(region => region.id === id)?.name ?? id),
      ...(feed.filter.states ?? []), ...(feed.filter.city ? [feed.filter.city] : [])].join(' · ') || 'Any location';
  }
  schedule(schedule: FeedSchedule): string {
    if (schedule.mode === 'OnInsert') return 'When matching events arrive';
    if (schedule.mode === 'Daily') return `Daily check at ${schedule.utcTime} UTC`;
    return `Checks every ${schedule.intervalHours} hour${schedule.intervalHours === 1 ? '' : 's'}`;
  }
}
