import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, TemplateRef, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { BracketPlayedSet, BracketSnapshot, snapshotStates } from '../../services/bracket-snapshot.models';
import { parseUtcDate } from '../../shared/utc-date';
import { startggEventUrl } from '../../shared/startgg-url';
import { PlayerCardComponent } from './player-card.component';
import { poolLabel } from './snapshot-path';
import { CompetitorCarouselComponent } from './competitor-carousel.component';
export { poolLabel } from './snapshot-path';

@Component({
  selector: 'app-bracket-snapshot',
  imports: [DatePipe, NgTemplateOutlet, PlayerCardComponent, CompetitorCarouselComponent],
  templateUrl: './snapshot-view.component.html',
  styleUrl: './snapshot-view.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SnapshotViewComponent {
  readonly snapshot = input.required<BracketSnapshot>();
  readonly current = input(true);
  readonly controls = input<TemplateRef<{ projected: boolean }> | null>(null);
  readonly utc = parseUtcDate;
  readonly eventUrl = startggEventUrl;
  readonly poolLabel = poolLabel;
  readonly mobile = signal(false);
  readonly history = computed(() => this.snapshot().playedSetsStatus === 'Complete' ? this.snapshot().playedSets ?? null : null);
  readonly wins = computed(() => this.history()?.filter(set => set.result === 'Win').length ?? 0);
  readonly losses = computed(() => this.history()?.filter(set => set.result === 'Loss').length ?? 0);
  readonly unresolved = computed(() => this.history()?.filter(set => set.result === 'Unresolved').length ?? 0);
  readonly cards = computed(() => new Map(this.snapshot().players.map(player => [player.startggPlayerId, player])));
  readonly player = computed(() => this.cards().get(this.snapshot().startggPlayerId));
  readonly state = computed(() => snapshotStates[this.snapshot().state] ?? { label: 'State unavailable', description: 'Check the saved snapshot again.' });

  constructor() {
    const host = inject(ElementRef<HTMLElement>), destroy = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(entries => {
        const width = entries[0]?.contentRect.width;
        if (width) this.mobile.set(width <= 640);
      });
      observer.observe(host.nativeElement);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  setUrl(set: BracketPlayedSet): string | null {
    const event = this.eventUrl(this.snapshot().eventSlug);
    return event && /^[1-9]\d*$/.test(set.setId) ? `${event}/set/${set.setId}` : null;
  }
}
