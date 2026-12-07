import { ChangeDetectionStrategy, Component, Input, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Subscription, defer, finalize, timeout } from 'rxjs';
import { FeedsService } from '../../services/feeds.service';
import { EventFeedSubscription, FeedDelivery } from '../../services/feeds.models';
import { UserService } from '../../services/user.service';
import { apiErrorMessage } from '../../shared/api-error';
import { parseUtcDate } from '../../shared/utc-date';

@Component({
  selector: 'app-feed-delivery-history', imports: [DatePipe],
  templateUrl: './feed-delivery-history.component.html', styleUrl: './feed-delivery-history.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class FeedDeliveryHistoryComponent implements OnDestroy {
  private readonly feeds = inject(FeedsService);
  private readonly users = inject(UserService);
  private readonly selected = signal<{ subscription: EventFeedSubscription; owner: string } | null>(null);
  private pending?: Subscription;
  private epoch = 0;
  @Input({ required: true }) set subscription(value: EventFeedSubscription) {
    this.clear();
    const account = this.users.account();
    this.selected.set({ subscription: value, owner: account ? `${account.userId}:${account.playerId}` : '' });
  }
  readonly canView = computed(() => !!this.identity() && this.selected()?.owner === this.identity());
  readonly utc = parseUtcDate;
  history: FeedDelivery[] = [];
  loading = false;
  error = '';

  constructor() {
    effect(() => {
      const identity = this.identity();
      const selected = this.selected();
      this.clear();
      if (identity && selected?.owner === identity) this.requestHistory(identity, selected.subscription);
    });
  }
  ngOnDestroy(): void { this.clear(); }
  private identity(): string {
    const account = this.users.account();
    return this.users.ready() && account?.isAdmin ? `${account.userId}:${account.playerId}` : '';
  }
  private clear(): void {
    this.epoch++;
    this.pending?.unsubscribe();
    this.pending = undefined;
    this.history = [];
    this.loading = false;
    this.error = '';
  }
  loadHistory(): void {
    const identity = this.identity(), selected = this.selected();
    if (!identity || selected?.owner !== identity || this.loading) return;
    this.requestHistory(identity, selected.subscription);
  }
  private requestHistory(identity: string, subscription: EventFeedSubscription): void {
    const epoch = ++this.epoch;
    const current = () => epoch === this.epoch && identity === this.identity() && subscription === this.selected()?.subscription;
    this.loading = true;
    this.error = '';
    this.pending = defer(() => this.feeds.getDeliveries(subscription.id)).pipe(timeout(15_000), finalize(() => {
      if (current()) this.loading = false;
    })).subscribe({
      next: history => { if (current()) this.history = history; },
      error: error => {
        if (!current()) return;
        this.history = [];
        this.error = apiErrorMessage(error, 'Delivery history is unavailable. Try refreshing it.', 'feed');
      }
    });
  }
  get lastSent(): Date | null {
    return this.history.filter(item => item.status === 'Sent').map(item => this.utc(item.completedAt))
      .filter((value): value is Date => value !== null).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  }
  get ambiguous(): boolean { return this.history.some(item => item.status === 'Unknown'); }
  statusDetail(status: string): string {
    const descriptions: Record<string, string> = {
      Pending: 'Waiting for an eligible delivery window.', Sending: 'A delivery attempt is in progress.',
      Sent: 'Delivery was confirmed.', Skipped: 'No notification was sent for this check.',
      Failed: 'Delivery failed. Review the destination before explicitly reconnecting.',
      Unknown: 'Delivery may have occurred. Check Discord before reconnecting; nothing will be resent automatically.',
      Cancelled: 'This delivery was cancelled.'
    };
    return descriptions[status] ?? 'The service returned an unfamiliar delivery state. Refresh history for updates.';
  }
}
