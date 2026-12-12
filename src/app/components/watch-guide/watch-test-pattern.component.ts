import { Component, effect, input, signal } from '@angular/core';
import type { StandbyMessage } from './channel-listing';

@Component({
  selector: 'app-watch-test-pattern',
  styleUrl: './watch-test-pattern.component.css',
  template: `
    <div class="slate">
      <strong>{{ message().label }}</strong>
      @if (message().nextReplay; as next) {
        @if (countdown(); as remaining) {
          <div class="clock">NEXT REPLAY IN <span role="timer" aria-label="Time until next replay">{{ remaining }}</span></div>
          <p [title]="next.title">{{ next.title }}</p>
        } @else {
          <p>Checking the schedule…</p>
        }
      } @else {
        <p>{{ message().description }}</p>
      }
    </div>
  `
})
export class WatchTestPatternComponent {
  readonly message = input.required<StandbyMessage>();
  readonly countdown = signal('');

  constructor() {
    effect(onCleanup => {
      const next = this.message().nextReplay;
      if (!next) return;
      let timer: number;
      const update = () => {
        // Recompute from Junes' deadline even when the browser delays a tick.
        const ms = next.dueAt - performance.now();
        if (ms <= 0) {
          this.countdown.set('');
          return;
        }
        const seconds = Math.ceil(ms / 1000);
        this.countdown.set([Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
          .map(value => String(value).padStart(2, '0')).join(':'));
        timer = window.setTimeout(update, Math.ceil(ms - (seconds - 1) * 1000));
      };
      update();
      onCleanup(() => clearTimeout(timer));
    });
  }
}
