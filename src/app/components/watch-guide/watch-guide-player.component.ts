import { AfterViewInit, Component, computed, ElementRef, input, model, OnChanges, OnDestroy, output, signal, ViewChild } from '@angular/core';
import { isPlaybackId } from '../../services/watch-guide.models';
import { createPlayer, loadPlayerSdk, PlayerControls, providerLink, WatchGuideMedia } from './watch-guide-player-sdk';

export type { WatchGuideMedia } from './watch-guide-player-sdk';

// Minimum visible viewport of each official embed, in CSS pixels.
export const PLAYER_MINIMUM = {
  twitch: { width: 400, height: 300 },
  youtube: { width: 200, height: 200 }
} as const;

type PlayerState = 'loading' | 'ready' | 'starting' | 'playing' | 'paused' | 'blocked' | 'delayed' | 'failed' | 'small' | 'invalid';

@Component({
  selector: 'app-watch-guide-player',
  host: { '[style.min-height.px]': 'minimum()?.height' },
  templateUrl: './watch-guide-player.component.html',
  styleUrl: './watch-guide-player.component.css'
})
export class WatchGuidePlayerComponent implements OnChanges, AfterViewInit, OnDestroy {
  readonly media = input.required<WatchGuideMedia>();
  readonly mutePreference = model<boolean>();
  readonly muted = signal(true);
  readonly canAdjustSound = computed(() => ['ready', 'starting', 'playing', 'paused'].includes(this.state()));
  readonly playing = output<void>();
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
  readonly minimum = computed(() => this.link() ? PLAYER_MINIMUM[this.media().provider] : null);

  @ViewChild('mount') private mount!: ElementRef<HTMLElement>;
  private observer?: ResizeObserver;
  private visibility?: IntersectionObserver;
  private visible = false;
  private player?: PlayerControls;
  private attempt = 0;
  private timeout?: ReturnType<typeof setTimeout>;
  private monitor?: number;
  private checkAt = 0;
  private cuedAt = 0;
  private drifted = false;
  private buffering = false;
  private muteChangedAt = 0;
  private reported = false;
  private current?: WatchGuideMedia;

  ngAfterViewInit(): void {
    this.observer = new ResizeObserver(() => this.syncPlayer());
    this.observer.observe(this.mount.nativeElement);
    this.visibility = new IntersectionObserver(entries => {
      this.visible = entries[entries.length - 1].intersectionRatio > .5;
      this.autoplay();
    }, { threshold: [0, .5, .501, 1] });
    this.visibility.observe(this.mount.nativeElement);
  }

  ngOnChanges(): void {
    if (this.observer) this.syncPlayer();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.visibility?.disconnect();
    this.stop();
  }

  private syncPlayer(): void {
    const media = this.media();
    const box = this.mount.nativeElement.getBoundingClientRect();
    const minimum = this.minimum();
    if (!minimum || box.width < minimum.width || box.height < minimum.height) {
      this.stop();
      this.state.set(minimum ? 'small' : 'invalid');
      return;
    }

    // Rotating can move the navigation out of page flow, past the visible player.
    if (this.state() === 'small' && this.visible) {
      this.mount.nativeElement.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    // A new clock sample for this slot must not replace the frame or cancel a pause.
    const old = this.current;
    if (old && old.identity === media.identity && old.provider === media.provider &&
        old.kind === media.kind && old.id === media.id) return;
    this.start();
  }

  private stop(): void {
    ++this.attempt;
    clearTimeout(this.timeout);
    clearInterval(this.monitor);
    this.checkAt = 0;
    this.drifted = this.buffering = this.reported = false;
    this.current = undefined;
    try { this.player?.destroy?.(); } catch { /* A detached provider frame can no longer handle commands. */ }
    this.player = undefined;
    this.mount.nativeElement.replaceChildren();
  }

  private fail(message: string): void {
    const media = this.current;
    this.stop();
    this.current = media; // A routine refresh should not retry failed or removed media.
    this.error.set(message);
    this.state.set('failed');
  }

  retry(): void {
    this.current = undefined;
    this.syncPlayer();
  }

  private fresh(): boolean {
    return !document.hidden && performance.now() < this.media().validUntil;
  }

  private position(): number {
    const media = this.media();
    if (media.startedAt === undefined) return media.offsetSeconds;
    return Math.max(0, Math.floor((performance.now() - media.startedAt) / 1000));
  }

  private autoplay(): void {
    if (this.visible && this.state() === 'ready') this.tune(this.mutePreference() ?? true);
  }

  // An explicit channel choice, Play or a newly visible program. Wait for the
  // provider's playing event before declaring success or remembering this game.
  tune(muted: boolean): void {
    if (!this.player || !this.fresh() || this.state() === 'loading') return;
    if (!this.visible && this.state() === 'ready') return;
    try {
      this.setMuted(muted);
      if (this.state() === 'playing' || this.state() === 'starting') return;
      const initial = this.state() === 'ready';
      this.state.set('starting');
      clearTimeout(this.timeout);
      // A slow start (including an ad) isn't a browser denial. Offer recovery
      // without restarting the video or changing its audio.
      this.timeout = setTimeout(() => this.state.set('delayed'), 10_000);
      if (this.media().kind === 'replay') {
        // YouTube has confirmed the cue. Its seekTo on a cued video can
        // initiate playback, so only seek here if that cue is out of date.
        if (this.media().provider === 'twitch' || !initial || this.position() !== this.cuedAt) {
          this.player.seek(this.position());
        }
      }
      this.player.play();
    } catch {
      this.fail(`The ${this.provider()} player is unavailable.`);
    }
  }

  private blocked(): void {
    if (this.state() !== 'starting' && this.state() !== 'delayed') return;
    clearTimeout(this.timeout);
    this.state.set('blocked');
    // Retry once with sound off. A browser denial isn't a viewer preference.
    if (!this.muted() && this.visible && this.fresh()) this.tune(true);
  }

  private setMuted(muted: boolean): void {
    this.muted.set(muted);
    this.muteChangedAt = performance.now();
    this.player?.setMuted(muted);
  }

  toggleMute(): void {
    if (!this.player) return;
    try {
      this.setMuted(!this.muted());
      this.mutePreference.set(this.muted());
    } catch {
      this.fail(`The ${this.provider()} player is unavailable.`);
    }
  }

  readMute(): void {
    if (!this.player || (this.state() !== 'playing' && this.state() !== 'paused')) return;
    // Both SDKs can return the previous value briefly after a scripted change.
    if (performance.now() - this.muteChangedAt < 750) return;
    try {
      const muted = this.player.getMuted();
      if (typeof muted === 'boolean' && muted !== this.muted()) {
        this.muted.set(muted);
        this.mutePreference.set(muted);
      }
    } catch { /* A transitioning iframe may not have a volume reading yet. */ }
  }

  private checkPosition(resumed = false, firstStart = false): void {
    if (!this.player || !this.fresh() || this.media().kind !== 'replay' ||
        this.state() !== 'playing' || this.buffering) return;
    const now = performance.now();
    if (!resumed && now < this.checkAt) return;
    this.checkAt = now + 10_000;
    try {
      const current = this.player.getCurrentTime();
      if (!Number.isFinite(current) || current < 0) return;
      const target = this.position();
      const difference = Math.abs(current - target);
      // Account for startup buffering once the provider has a real position.
      // After that, ignore keyframe rounding and single-sample stalls.
      const delayedStart = firstStart && current > 0;
      if ((resumed && difference >= 1) || (difference > 5 && (this.drifted || delayedStart))) {
        this.drifted = false;
        this.player.seek(target);
      } else {
        this.drifted = difference > 5;
      }
    } catch { /* Retry a transient missing time reading on the next check. */ }
  }

  private onPlaying(): void {
    clearTimeout(this.timeout);
    if (!this.fresh()) return;
    const resumed = this.state() === 'paused' || this.state() === 'ready' || this.state() === 'blocked';
    const firstStart = !this.reported;
    this.buffering = false;
    this.state.set('playing');
    if (firstStart) {
      this.reported = true;
      this.playing.emit();
    }
    this.checkPosition(resumed, firstStart);
  }

  private async start(): Promise<void> {
    this.stop();
    this.state.set('loading');
    const media = this.media();
    this.current = media;
    const attempt = this.attempt;
    const active = () => attempt === this.attempt && this.fresh();
    try {
      await loadPlayerSdk(media.provider);
      if (!active()) return;
      this.timeout = setTimeout(() => {
        if (active()) this.fail(`The ${this.provider()} player took too long to respond.`);
      }, 12_000);
      const mount = this.mount.nativeElement;
      this.player = createPlayer(mount, media, {
        active,
        position: () => this.cuedAt = this.position(),
        ready: () => {
          if (!active() || this.state() !== 'loading') return;
          clearTimeout(this.timeout);
          this.state.set('ready');
          this.monitor = window.setInterval(() => {
            this.readMute();
            this.checkPosition();
          }, 1000);
          this.autoplay();
        },
        playing: () => this.onPlaying(),
        buffering: () => { this.buffering = true; },
        paused: () => {
          if (this.state() === 'playing') {
            this.state.set('paused');
            this.drifted = false;
          }
        },
        blocked: () => this.blocked(),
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
