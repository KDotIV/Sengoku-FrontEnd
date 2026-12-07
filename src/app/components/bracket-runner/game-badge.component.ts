import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { gameById, gameName } from '../../shared/game-catalogue';

@Component({
  selector: 'app-bracket-game-badge',
  templateUrl: './game-badge.component.html',
  styleUrl: './game-badge.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-game-id]': 'gameId()' }
})
export class GameBadgeComponent {
  readonly gameId = input.required<number>();
  readonly name = input.required<string>();
  readonly enteredEvents = input.required<number>();
  readonly failedImage = signal('');
  readonly label = computed(() => gameName(this.gameId(), this.name()));
  readonly image = computed(() => {
    const path = gameById(this.gameId())?.image;
    // Local catalogue artwork only; unknown/provider-only images retain text.
    return path?.startsWith('/TournamentCards/') && path !== this.failedImage() ? path : null;
  });
  imageFailed(): void { this.failedImage.set(this.image() ?? ''); }
}
