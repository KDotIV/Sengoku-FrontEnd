import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, OnDestroy, Output, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, exhaustMap, finalize, switchMap, takeUntil, takeWhile, timeout, timer } from 'rxjs';
import { FeedsService } from '../../services/feeds.service';
import { EventFeedOptions, EventFeedSubscription, FeedDelivery } from '../../services/feeds.models';
import { apiErrorMessage } from '../../shared/api-error';
import { parseUtcDate } from '../../shared/utc-date';

@Component({
  selector: 'app-feed-subscription', imports: [FormsModule, DatePipe],
  templateUrl: './feed-subscription.component.html', styleUrl: './feed-subscription.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class FeedSubscriptionComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) subscription!: EventFeedSubscription;
  @Input({ required: true }) options!: EventFeedOptions;
  @Output() updated = new EventEmitter<EventFeedSubscription>();
  @Output() removed = new EventEmitter<string>();
  private readonly feeds = inject(FeedsService);
  private requests = new Subscription();
  private oauth?: Subscription;
  private popup: Window | null = null;
  current!: EventFeedSubscription;
  webhookUrl = '';
  busy = '';
  error = '';
  message = '';
  history: FeedDelivery[] = [];
  historyLoading = false;
  historyError = '';
  recoveryRequired = false;
  unavailable = false;
  confirmUnsubscribe = false;
  readonly utc = parseUtcDate;

  ngOnChanges(): void {
    const changed = this.current?.id !== this.subscription.id;
    this.current = this.subscription;
    if (changed) {
      this.stop();
      this.requests = new Subscription();
      this.error = this.message = this.webhookUrl = '';
      this.history = [];
      this.unavailable = this.recoveryRequired = this.confirmUnsubscribe = false;
      this.refresh();
    }
    if (!this.options.discordConnectionAvailable && this.busy === 'oauth') this.cancelOAuth();
  }
  ngOnDestroy(): void { this.stop(); }
  private stop(): void {
    this.requests.unsubscribe();
    this.oauth?.unsubscribe();
    this.closePopup();
    this.webhookUrl = '';
    this.busy = '';
  }
  private update(value: EventFeedSubscription): void {
    this.current = value;
    this.updated.emit(value);
  }
  get canWrite(): boolean { return !this.busy && !this.recoveryRequired && !this.unavailable; }
  get lastSent(): Date | null {
    return this.history.filter(item => item.status === 'Sent').map(item => this.utc(item.completedAt))
      .filter((value): value is Date => value !== null).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  }
  get ambiguous(): boolean { return this.history.some(item => item.status === 'Unknown'); }
  get cooldownMessage(): string {
    const hours = this.current.cooldownHours;
    if (typeof hours !== 'number' || !Number.isInteger(hours) || hours < 0 || hours > 168) {
      return 'The delivery cooldown is unavailable. Refresh status to check the current policy.';
    }
    if (hours === 0) return 'No extra cooldown is configured for this feed. Scheduled checks and delivery retry delays still apply.';
    return `Confirmed event digests are sent at least ${hours} ${hours === 1 ? 'hour' : 'hours'} apart. Connecting or reconnecting does not reset this cooldown.`;
  }
  loadHistory(): void {
    if (this.historyLoading || this.unavailable) return;
    this.historyLoading = true;
    this.historyError = '';
    this.requests.add(this.feeds.getDeliveries(this.current.id).pipe(timeout(15_000), finalize(() => this.historyLoading = false)).subscribe({
      next: history => this.history = history,
      error: error => { this.history = []; this.historyError = apiErrorMessage(error, 'Delivery history is unavailable. Try refreshing it.', 'feed'); }
    }));
  }
  refresh(): void {
    if (this.busy) return;
    this.error = this.message = '';
    this.reconcile();
  }
  private reconcile(): void {
    this.busy = 'refresh';
    this.recoveryRequired = true;
    this.requests.add(this.feeds.getSubscription(this.current.id).pipe(timeout(15_000), finalize(() => this.busy = '')).subscribe({
      next: current => {
        this.update(current);
        this.recoveryRequired = this.unavailable = false;
        this.message = 'Current subscription state loaded. Review the destination and delivery history before reconnecting.';
        this.loadHistory();
      },
      error: error => {
        if (error instanceof HttpErrorResponse && error.status === 404) { this.removed.emit(this.current.id); return; }
        this.unavailable = error instanceof HttpErrorResponse && [401, 403].includes(error.status);
        this.error = 'The current subscription state could not be checked. Refresh status before trying another change.';
      }
    }));
  }
  connectWebhook(): void {
    if (!this.canWrite || !this.options.discordWebhookConnectionAvailable) return;
    const webhookUrl = this.webhookUrl.trim();
    this.webhookUrl = ''; // Clear even invalid submissions; never persist or log it.
    this.error = this.message = '';
    if (!webhookUrl) { this.error = 'Paste a Discord channel webhook URL.'; return; }
    this.busy = 'webhook';
    this.requests.add(this.feeds.connectWebhook({ feedId: this.current.feedId, webhookUrl, expectedVersion: this.current.version })
      .pipe(timeout(30_000)).subscribe({
        next: current => {
          this.update(current);
          this.busy = '';
          this.message = 'Discord webhook connected. A connection acknowledgement is separate from an event notification.';
          this.loadHistory();
        },
        error: error => {
          this.error = error?.name === 'TimeoutError' ? 'The connection response timed out. Checking whether it was saved…'
            : apiErrorMessage(error, 'Connection could not be confirmed. Checking the saved state…', 'discord-connect');
          this.reconcile();
        }
      }));
  }
  connectOAuth(): void {
    if (!this.canWrite || !this.options.discordConnectionAvailable) return;
    this.error = this.message = '';
    try {
      this.popup = window.open('about:blank', '_blank', 'popup,width=620,height=760');
      if (this.popup) this.popup.opener = null;
    } catch { this.popup = null; }
    if (!this.popup) { this.error = 'Allow popups for Sengoku to connect through Discord.'; return; }
    const version = this.current.version;
    const id = this.current.id;
    let connected = false;
    this.busy = 'oauth';
    this.message = 'Choose a Discord channel in the new window. It may show a confirmation response; this page will check the connection.';
    this.oauth = this.feeds.connectDiscord(id).pipe(timeout(30_000), switchMap(result => {
      const url = new URL(result.authorizationUrl);
      if (url.protocol !== 'https:' || url.hostname !== 'discord.com' || url.pathname !== '/oauth2/authorize' || url.port || url.username || url.password) {
        throw new Error('The Discord authorization link was not valid.');
      }
      if (this.popup && !this.popup.closed) this.popup.location.href = url.href;
      return timer(0, 5000).pipe(
        exhaustMap(() => this.feeds.getSubscription(id).pipe(timeout(10_000))),
        takeWhile(current => !(current.connectionStatus === 'Connected' && current.version > version) && !!this.popup && !this.popup.closed, true),
        takeUntil(timer(300_000))
      );
    }), finalize(() => { this.closePopup(); if (this.busy === 'oauth') this.busy = ''; })).subscribe({
      next: current => {
        this.update(current);
        connected = current.connectionStatus === 'Connected' && current.version > version;
      },
      complete: () => {
        if (connected) { this.message = 'Discord connection confirmed.'; this.loadHistory(); }
        else { this.message = ''; this.error = 'Discord connection was not confirmed. Checking the saved state before you retry.'; this.reconcile(); }
      },
      error: error => { this.message = ''; this.error = apiErrorMessage(error, 'Discord connection could not be confirmed.', 'discord-connect'); this.reconcile(); }
    });
  }
  cancelOAuth(): void {
    if (this.busy !== 'oauth') return;
    this.oauth?.unsubscribe();
    this.closePopup();
    this.message = '';
    this.error = 'Discord setup stopped. Checking for any completed connection.';
    this.reconcile();
  }
  private closePopup(): void {
    try { if (this.popup && !this.popup.closed) this.popup.close(); } catch { /* It may already be gone. */ }
    this.popup = null;
  }
  unsubscribe(): void {
    if (!this.canWrite || !this.confirmUnsubscribe) return;
    this.busy = 'unsubscribe';
    this.error = this.message = this.webhookUrl = '';
    this.requests.add(this.feeds.unsubscribe(this.current.id).pipe(timeout(30_000)).subscribe({
      next: () => { this.busy = ''; this.removed.emit(this.current.id); },
      error: error => { this.confirmUnsubscribe = false; this.error = apiErrorMessage(error, 'Unsubscribe could not be confirmed.', 'feed'); this.reconcile(); }
    }));
  }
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
