import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { gameById } from '../../shared/game-catalogue';

/** Decorative game artwork, separate from Provider's authoritative feed options. */
@Component({
  selector: 'app-feed-game-banner',
  templateUrl: './feed-game-banner.component.html',
  styleUrl: './feed-game-banner.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' }
})
export class FeedGameBannerComponent {
  readonly gameIds = input.required<readonly number[]>();
  private readonly failedImages = signal<readonly string[]>([]);
  readonly images = computed(() => {
    const localImages = this.gameIds().map(id => gameById(id)?.image)
      .filter((image): image is string => !!image?.startsWith('/TournamentCards/'));
    return [...new Set(localImages)].slice(0, 3)
      .filter(image => !this.failedImages().includes(image));
  });

  imageFailed(image: string): void {
    this.failedImages.update(failed => failed.includes(image) ? failed : [...failed, image]);
  }
}
