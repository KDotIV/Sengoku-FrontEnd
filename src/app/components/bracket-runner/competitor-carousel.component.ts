import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { BracketPlayedSet, BracketSnapshot, terminalSnapshot } from '../../services/bracket-snapshot.models';
import { parseUtcDate } from '../../shared/utc-date';
import { startggEventUrl } from '../../shared/startgg-url';
import { PlayerCardComponent } from './player-card.component';
import { opponentContext, pathGroups, poolLabel } from './snapshot-path';

interface CompetitorSlide {
  key: string; playerId: number; name: string; context: string;
  alternatives?: boolean; playedSet?: BracketPlayedSet;
}

@Component({
  selector: 'app-competitor-carousel',
  imports: [DatePipe, NgTemplateOutlet, PlayerCardComponent],
  templateUrl: './competitor-carousel.component.html',
  styleUrl: './competitor-carousel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CompetitorCarouselComponent {
  private static nextId = 0;
  readonly id = `competitor-path-${++CompetitorCarouselComponent.nextId}`;
  readonly snapshot = input.required<BracketSnapshot>();
  readonly current = input(true);
  readonly mobile = input(false);
  readonly view = signal<'upcoming' | 'played'>('upcoming');
  readonly cursor = signal(0);
  readonly utc = parseUtcDate;
  readonly poolLabel = poolLabel;
  readonly terminal = computed(() => terminalSnapshot(this.snapshot()));
  readonly cards = computed(() => new Map(this.snapshot().players.map(player => [player.startggPlayerId, player])));
  readonly upcoming = computed<CompetitorSlide[]>(() => this.terminal() ? [] : pathGroups(this.snapshot()).flatMap(group =>
    group.entries.map(entry => ({ key: `${entry.pathStep}:${entry.pathSetId}:${entry.playerLink}`,
      playerId: entry.playerLink, name: entry.gamerTag,
      context: opponentContext(this.snapshot(), group, this.current()),
      alternatives: new Set(group.entries.map(item => item.entrantId)).size > 1 }))));
  readonly played = computed<CompetitorSlide[]>(() => this.snapshot().playedSetsStatus !== 'Complete' ? [] :
    (this.snapshot().playedSets ?? []).map(set => ({ key: set.setId, playerId: set.opponentStartggPlayerId,
      name: set.opponentName, context: 'Played opponent', playedSet: set })));
  readonly showingPlayed = computed(() => this.terminal() || !this.upcoming().length || this.view() === 'played');
  readonly slides = computed(() => this.showingPlayed() ? this.played() : this.upcoming());
  readonly capacity = computed(() => this.mobile() ? 1 : 3);
  readonly start = computed(() => Math.min(this.cursor(), Math.max(0, this.slides().length - this.capacity())));
  readonly visible = computed(() => this.slides().slice(this.start(), this.start() + this.capacity()));
  readonly atEnd = computed(() => this.start() + this.capacity() >= this.slides().length);
  readonly previousName = computed(() => this.slides()[this.start() - 1]?.name);
  readonly nextName = computed(() => this.slides()[this.start() + this.capacity()]?.name);
  private readonly captureKey = computed(() => `${this.snapshot().watchId}:${this.snapshot().snapshotId}:${this.snapshot().phaseGroupId}`);
  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  private frame: number | null = null;
  private animation: Animation | null = null;
  private gesture: { id: number; x: number; y: number } | null = null;

  constructor() {
    // A saved-snapshot read with the same identity must not interrupt browsing.
    effect(() => { this.captureKey(); this.view.set('upcoming'); this.cursor.set(0); this.stopAnimation(); });
    effect(() => { this.view(); this.cursor.set(0); this.stopAnimation(); });
    effect(() => { this.mobile(); this.stopAnimation(); this.gesture = null; });
    inject(DestroyRef).onDestroy(() => this.stopAnimation());
  }

  move(direction: number): void {
    const next = Math.max(0, Math.min(this.start() + direction, this.slides().length - this.capacity()));
    if (next === this.start()) return;
    this.cursor.set(next);
    this.stopAnimation();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      const axis = this.mobile() ? 'Y' : 'X';
      this.animation = this.track()?.nativeElement.animate([
        { transform: `translate${axis}(${direction * 36}px)` }, { transform: `translate${axis}(0)` }
      ], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }) ?? null;
    });
  }

  swipeStart(event: PointerEvent): void {
    if (!this.mobile() || !event.isPrimary) return;
    this.gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  swipeEnd(event: PointerEvent): void {
    const start = this.gesture;
    this.gesture = null;
    if (!this.mobile() || !start || start.id !== event.pointerId) return;
    const dy = event.clientY - start.y, dx = event.clientX - start.x;
    if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx) * 1.25) this.move(dy < 0 ? 1 : -1);
  }
  cancelSwipe(): void { this.gesture = null; }

  setUrl(set: BracketPlayedSet): string | null {
    const event = startggEventUrl(this.snapshot().eventSlug);
    return event && /^[1-9]\d*$/.test(set.setId) ? `${event}/set/${set.setId}` : null;
  }
  private stopAnimation(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.animation?.cancel(); this.animation = null;
  }
}
