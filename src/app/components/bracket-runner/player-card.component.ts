import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { BracketPlayerCard } from '../../services/bracket-snapshot.models';
import { startggEventUrl } from '../../shared/startgg-url';
import { parseUtcDate } from '../../shared/utc-date';
import { GameBadgeComponent } from './game-badge.component';

@Component({
  selector: 'app-bracket-player-card',
  imports: [DatePipe, NgTemplateOutlet, GameBadgeComponent],
  templateUrl: './player-card.component.html',
  styleUrl: './player-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.banner]': 'banner()', '[class.compact]': 'compact()' }
})
export class PlayerCardComponent {
  readonly player = input.required<BracketPlayerCard>();
  readonly context = input('');
  readonly banner = input(false);
  readonly compact = input(false);
  readonly failedImage = signal('');
  readonly eventUrl = startggEventUrl;
  readonly utc = parseUtcDate;
  readonly imageUrl = computed(() => {
    const url = this.player().profileImageUrl;
    if (!url || url === this.failedImage()) return null;
    try { return ['https:', 'http:'].includes(new URL(url).protocol) ? url : null; }
    catch { return null; }
  });
  readonly initials = computed(() => Array.from(this.player().gamerTag.trim()).slice(0, 2).join('').toUpperCase() || '?');
  imageFailed(): void { this.failedImage.set(this.player().profileImageUrl ?? ''); }
  ordinal(value: number): string {
    if (value % 100 >= 11 && value % 100 <= 13) return 'th';
    return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[value % 10] ?? 'th';
  }
}
