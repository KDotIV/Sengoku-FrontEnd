import { ChangeDetectionStrategy, Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Subscription, finalize, timeout } from 'rxjs';
import { FeedsService } from '../../services/feeds.service';
import { EventFeedOptions, EventFeedPreview, FeedBracket, UpcomingFeedEvent } from '../../services/feeds.models';
import { apiErrorMessage } from '../../shared/api-error';
import { parseUtcDate } from '../../shared/utc-date';
import { feedGameHeader, gameName } from '../../shared/game-catalogue';
import type { FeedSummary } from './feeds.component';

@Component({
  selector: 'app-feed-preview', imports: [DatePipe], templateUrl: './feed-preview.component.html',
  styleUrl: './feed-preview.component.css', changeDetection: ChangeDetectionStrategy.Eager
})
export class FeedPreviewComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) feed!: FeedSummary;
  @Input({ required: true }) options!: EventFeedOptions;
  private readonly feeds = inject(FeedsService);
  private pending?: Subscription;
  loading = false;
  error = '';
  preview: EventFeedPreview | null = null;
  failedImages = new Set<number>();
  readonly utc = parseUtcDate;
  ngOnChanges(): void { this.refresh(); }
  ngOnDestroy(): void { this.pending?.unsubscribe(); }
  refresh(): void {
    this.pending?.unsubscribe();
    this.preview = null;
    this.loading = true;
    this.error = '';
    this.pending = this.feeds.preview(this.feed.filter).pipe(timeout(30_000), finalize(() => this.loading = false)).subscribe({
      next: preview => this.preview = preview,
      error: error => this.error = apiErrorMessage(error, 'The preview is unavailable. Please try again.', 'feed')
    });
  }
  get groups() {
    return this.feed.filter.gameIds.map(gameId => ({
      id: gameId, name: gameName(gameId, this.options.games.find(game => game.id === gameId)?.name),
      events: (this.preview?.events ?? []).map(event => ({ event,
        brackets: event.brackets.filter(bracket => bracket.gameId === gameId).sort((a, b) => this.sortTime(event, a) - this.sortTime(event, b))
      })).filter(item => item.brackets.length).sort((a, b) => this.sortTime(a.event, a.brackets[0]) - this.sortTime(b.event, b.brackets[0]))
    })).filter(group => group.events.length);
  }
  bracketTime(event: UpcomingFeedEvent, bracket: FeedBracket): Date | null {
    const time = parseUtcDate(bracket.startTimeUtc);
    const start = parseUtcDate(event.startTimeUtc);
    const end = parseUtcDate(event.endTimeUtc);
    if (!time || (start && time < start) || (start && end && end > start && time > end)) return null;
    return time;
  }
  private sortTime(event: UpcomingFeedEvent, bracket: FeedBracket): number {
    return (this.bracketTime(event, bracket) ?? parseUtcDate(event.startTimeUtc))?.getTime() ?? Number.MAX_SAFE_INTEGER;
  }
  header(gameId: number): string | null {
    return this.failedImages.has(gameId) ? null : feedGameHeader(gameId);
  }
  signup(slug: string): string | null {
    return /^tournament\/[a-z\d/_-]+$/i.test(slug) ? `https://www.start.gg/${slug}` : null;
  }
  location(event: UpcomingFeedEvent): string {
    return event.isOnline ? 'Online' : [event.city, event.state].filter(Boolean).join(', ');
  }
}
