import { DestroyRef, Injectable, NgZone, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

export interface ViewerPreferences {
  muted?: boolean;
  session?: string;
}

/** One visible player per guide. Exchange preferences and vetoes, never playable media. */
@Injectable()
export class WatchGuideWindow {
  private readonly route = inject(ActivatedRoute).snapshot;
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  readonly compact = this.route.data['playerOnly'] === true;
  readonly gameId = this.compact ? this.route.paramMap.get('gameId') : null;
  readonly detached = signal(false);
  readonly message = signal('');
  private child?: Window;
  private childGame?: number;
  private monitor?: number;
  private disconnect?: () => void;
  private preferences: ViewerPreferences = {};
  private readonly opener = this.compact ? this.guideOpener() : null;
  readonly initial = this.initialPreferences();

  onRestriction(accept: (id: number, data: unknown) => void): () => void {
    const receive = (event: MessageEvent) => {
      const partner = this.compact ? this.opener : this.child;
      const game = this.compact ? Number(this.gameId) : this.childGame;
      if (partner && game && event.origin === location.origin && event.source === partner &&
          event.data?.type === 'watch-guide-restriction' && event.data.gameId === game) {
        accept(game, event.data.lock);
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }

  shareRestriction(gameId: number, lock: unknown): void {
    const target = this.compact ? this.opener : this.child;
    if (target && !target.closed && (this.compact ? Number(this.gameId) : this.childGame) === gameId) {
      target.postMessage({ type: 'watch-guide-restriction', gameId, lock }, location.origin);
    }
  }

  constructor() {
    const cleanup = () => this.close();
    window.addEventListener('pagehide', cleanup);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('pagehide', cleanup);
      this.close();
    });
  }

  private guideOpener(): Window | null {
    try {
      const opener: Window | null = window.opener;
      if (opener && opener.location.origin === location.origin &&
          opener.location.pathname.replace(/\/$/, '') === '/watch-guide') {
        return opener;
      }
    } catch { /* An unrelated opener cannot participate in the handoff. */ }
    return null;
  }

  private initialPreferences(): ViewerPreferences {
    if (!this.opener) return {};
    const params = new URLSearchParams(location.hash.slice(1));
    const sound = params.get('sound');
    return {
      muted: sound === 'off' ? true : sound === 'on' ? false : undefined,
      session: params.get('session') ?? undefined
    };
  }

  open(gameId: number, preferences: ViewerPreferences, restore: (prefs: ViewerPreferences) => void): void {
    if (this.compact || this.child) return;
    this.message.set('');
    const fragment = new URLSearchParams();
    if (preferences.muted !== undefined) fragment.set('sound', preferences.muted ? 'off' : 'on');
    if (preferences.session) fragment.set('session', preferences.session);
    const path = this.router.serializeUrl(this.router.createUrlTree(['/watch-guide/popout', gameId]));
    const url = fragment.size ? path + '#' + fragment : path;
    try {
      this.child = window.open(url, '_blank', 'popup,width=720,height=530,resizable=yes') ?? undefined;
    } catch { this.child = undefined; }
    if (!this.child || this.child.closed) {
      this.child = undefined;
      this.message.set('Allow pop-ups for BattleLedger and try again.');
      return;
    }
    this.childGame = gameId;
    this.preferences = preferences;
    this.detached.set(true);
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== this.child ||
          event.data?.type !== 'watch-guide-preferences' || event.data.gameId !== gameId) return;
      const { muted, session } = event.data;
      if (typeof muted === 'boolean') this.preferences.muted = muted;
      if (typeof session === 'string') this.preferences.session = session;
    };
    window.addEventListener('message', receive);
    this.disconnect = () => window.removeEventListener('message', receive);
    // Check for a native close without re-rendering the guide on every tick.
    this.zone.runOutsideAngular(() => {
      this.monitor = window.setInterval(() => {
        if (this.child?.closed) this.zone.run(() => restore(this.close()));
      }, 500);
    });
  }

  sync(preferences: ViewerPreferences): void {
    if (this.opener && !this.opener.closed) {
      this.opener.postMessage({ type: 'watch-guide-preferences', gameId: Number(this.gameId), ...preferences }, location.origin);
    }
  }

  focus(): void { this.child?.focus(); }

  close(): ViewerPreferences {
    clearInterval(this.monitor);
    this.disconnect?.();
    this.disconnect = undefined;
    if (this.child && !this.child.closed) this.child.close();
    this.child = undefined;
    this.childGame = undefined;
    this.detached.set(false);
    return this.preferences;
  }

  returnToGuide(): void {
    if (this.opener && !this.opener.closed) {
      this.opener.focus();
      window.close();
    } else {
      location.replace('/watch-guide');
    }
  }
}
