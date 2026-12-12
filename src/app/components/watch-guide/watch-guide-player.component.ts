import { AfterViewInit, Component, computed, ElementRef, input, OnChanges, OnDestroy, output, signal, ViewChild } from '@angular/core';
import { isPlaybackId } from '../../services/watch-guide.models';
import { createPlayer, loadPlayerSdk, PlayerControls, providerLink, WatchGuideMedia } from './watch-guide-player-sdk';

export type { WatchGuideMedia } from './watch-guide-player-sdk';

type PlayerState = 'loading' | 'ready' | 'playing' | 'blocked' | 'failed' | 'small' | 'invalid';

@Component({
  selector: 'app-watch-guide-player',
  templateUrl: './watch-guide-player.component.html',
  styleUrl: './watch-guide-player.component.css'
})
export class WatchGuidePlayerComponent implements OnChanges, AfterViewInit, OnDestroy {
  readonly media = input.required<WatchGuideMedia>();
  readonly ended = output<void>();
  readonly state = signal<PlayerState>('loading');
  readonly error = signal('');
  readonly provider = computed(() => this.media().provider === 'twitch' ? 'Twitch' : 'YouTube');
  readonly link = computed(() => {
    const media = this.media();
    const { provider, kind, id, offsetSeconds } = media;
    if ((kind !== 'live' && kind !== 'replay') || !isPlaybackId(provider, id, kind) ||
        !Number.isSafeInteger(offsetSeconds) || offsetSeconds < 0) return null;
    return providerLink(media);
  });

  @ViewChild('mount') private mount!: ElementRef<HTMLElement>;
  private observer?: ResizeObserver;
  private player?: PlayerControls;
  private attempt = 0;
  private timeout?: ReturnType<typeof setTimeout>;
  private current?: WatchGuideMedia;

  ngAfterViewInit(): void {
    this.observer = new ResizeObserver(() => this.syncPlayer());
    this.observer.observe(this.mount.nativeElement);
  }

  ngOnChanges(): void {
    if (this.observer) this.syncPlayer();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.stop();
  }

  private syncPlayer(): void {
    const media = this.media();
    const box = this.mount.nativeElement.getBoundingClientRect();
    const fits = media.provider === 'twitch' ? box.width >= 400 && box.height >= 300 :
      box.width >= 200 && box.height >= 200;
    if (!this.link() || !fits) {
      this.stop();
      this.state.set(this.link() ? 'small' : 'invalid');
      return;
    }

    // Polling updates the provider link and retry offset, never an active user's seek position.
    const old = this.current;
    if (old && old.identity === media.identity && old.provider === media.provider &&
        old.kind === media.kind && old.id === media.id) return;
    this.start();
  }

  private stop(): void {
    ++this.attempt;
    clearTimeout(this.timeout);
    this.current = undefined;
    try { this.player?.destroy?.(); } catch { /* A detached provider frame can no longer handle commands. */ }
    this.player = undefined;
    this.mount.nativeElement.replaceChildren();
  }

  private fail(message: string): void {
    const media = this.current;
    this.stop();
    this.current = media; // A routine refresh should not retry blocked or removed media.
    this.error.set(message);
    this.state.set('failed');
  }

  retry(): void {
    this.current = undefined;
    this.syncPlayer();
  }

  togglePlay(): void {
    try {
      if (this.state() === 'playing') this.player?.pause();
      else this.player?.play();
    } catch {
      this.fail(`The ${this.provider()} player is unavailable.`);
    }
  }

  private async start(): Promise<void> {
    this.stop();
    this.state.set('loading');
    const media = this.media();
    this.current = media;
    const attempt = this.attempt;
    const active = () => attempt === this.attempt;
    try {
      await loadPlayerSdk(media.provider);
      if (!active()) return;
      this.timeout = setTimeout(() => {
        if (active()) this.fail(`The ${this.provider()} player took too long to respond.`);
      }, 12_000);
      const mount = this.mount.nativeElement;
      this.player = createPlayer(mount, media, {
        active,
        ready: () => {
          if (!active()) return;
          clearTimeout(this.timeout);
          this.state.set('ready');
        },
        playing: () => { if (active()) this.state.set('playing'); },
        paused: () => { if (active()) this.state.set('ready'); },
        blocked: () => { if (active()) this.state.set('blocked'); },
        failed: message => { if (active()) this.fail(message); },
        ended: () => {
          if (!active()) return;
          this.fail(media.kind === 'live' ? 'The stream has ended or is offline.' : 'This replay has ended.');
          this.ended.emit();
        }
      });
      const frame = mount.querySelector('iframe');
      if (frame) {
        frame.title = `${this.provider()} ${media.kind} player`;
        frame.style.width = frame.style.height = '100%';
        frame.style.display = 'block';
        frame.style.border = '0';
      }
    } catch {
      if (active()) this.fail(`The ${this.provider()} player could not load.`);
    }
  }
}
