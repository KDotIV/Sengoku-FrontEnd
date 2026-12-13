import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ChannelGuide, GuideChannel, LiveStream } from '../../services/watch-guide.models';
import { WatchGuideService } from '../../services/watch-guide.service';
import { repeatGuardMs } from '../../shared/public-reads';
import { parseUtcDate } from '../../shared/utc-date';
import type { WatchGuideMedia } from './watch-guide-player.component';
import { WatchGuideWindow } from './watch-guide-window';

type Status = 'loading' | 'ready' | 'unavailable';
export interface GuideRow {
  channel: GuideChannel;
  status: Status;
  guide: ChannelGuide | null;
  /** Monotonic timestamp corresponding to this guide's serverTime. */
  observedAt?: number;
}

const lastChannelKey = 'battleledger.watch-guide.last-game';
const refreshMs = 30_000;
const staleMs = 60_000;
const instant = (date: string) => parseUtcDate(date)!.getTime(); // Validated by the guide reader.
export const liveSession = (item: LiveStream) => item.provider + ':' + item.sessionId;

// Coalesce duplicate triggers without postponing a programming deadline.
class Poll {
  request?: Subscription;
  private refresh?: number;
  private failures = 0;
  private nextRetry = 0;

  get busy(): boolean { return !!this.request && !this.request.closed; }

  allowRetry(): boolean {
    const now = performance.now();
    if (this.busy || now < this.nextRetry) return false;
    this.nextRetry = now + repeatGuardMs;
    return true;
  }

  cancel(): void {
    this.request?.unsubscribe();
    clearTimeout(this.refresh);
  }

  schedule(read: () => void, failed = false, remaining = Infinity): void {
    clearTimeout(this.refresh);
    this.failures = failed ? this.failures + 1 : 0;
    const delay = failed ? Math.min(60_000, 5000 * 2 ** (this.failures - 1)) : refreshMs;
    if (delay < remaining) this.refresh = window.setTimeout(read, delay);
  }
}

class ChannelPoll extends Poll {
  expiry?: number;
  startedAt = -1;
  version = -1;
  serverTime = -1;
  requestedAt = -1;
  observedAt = -1;
  expiresAt = -1;
  readonly preference = signal<string | undefined>(undefined);

  stop(): void {
    this.cancel();
    clearTimeout(this.expiry);
  }
}

/** Scoped to the connected page. The preview has no subscriptions or provider traffic. */
@Injectable()
export class WatchGuideState {
  private readonly viewer = inject(WatchGuideWindow);
  readonly channelIndex = signal(0);
  private readonly api = inject(WatchGuideService);
  private readonly document = inject(DOCUMENT);
  private readonly roster = new Poll();
  private readonly polls = new Map<number, ChannelPoll>();
  private readonly selectedId = signal<number | null>(null);
  private readonly pendingTune = signal<number | null>(null);
  private tuneTimer?: number;
  private nextTune = 0;
  private resumeTimer?: number;
  private nextResume = 0;
  private limitTimer?: number;
  readonly limited = signal(false);
  readonly rows = signal<GuideRow[]>([]);
  readonly rosterStatus = signal<Status>('loading');
  readonly selected = computed(() => {
    const row = this.rows().find(row => row.channel.gameId === this.selectedId());
    return row && this.pendingTune() === row.channel.gameId
      ? { ...row, status: 'loading' as const, guide: null } : row ?? null;
  });
  readonly live = computed(() => {
    const guide = this.selected()?.guide;
    if (guide?.kind !== 'live') return null;
    const preferred = this.polls.get(guide.gameId)?.preference();
    return guide.live.find(item => liveSession(item) === preferred) ?? null;
  });
  readonly media = computed<WatchGuideMedia | null>(() => {
    const guide = this.selected()?.guide;
    if (!guide) return null;
    const poll = this.polls.get(guide.gameId)!;
    const stream = this.live();
    if (stream) return {
      provider: stream.provider, kind: 'live', id: stream.key, offsetSeconds: 0,
      validUntil: poll.expiresAt,
      identity: [guide.gameId, 'live', liveSession(stream), stream.key].join(':')
    };
    if (guide.kind !== 'replay' || !guide.replay || guide.offsetSeconds === null) return null;
    const { video, startsAt } = guide.replay;
    return {
      provider: video.provider, kind: 'replay', id: video.videoId, offsetSeconds: guide.offsetSeconds,
      validUntil: poll.expiresAt,
      startedAt: poll.observedAt - (poll.serverTime - instant(startsAt)),
      identity: [guide.gameId, 'replay', video.provider, video.videoId, instant(startsAt)].join(':')
    };
  });

  constructor() {
    const visibility = () => this.document.hidden ? this.pause() : this.requestResume();
    const reconnect = () => {
      if (this.document.hidden || this.limited()) return;
      // Connectivity events can arrive in bursts. A visibility restore or
      // quota recovery already refreshes the whole lineup and cancels this.
      clearTimeout(this.resumeTimer);
      this.resumeTimer = window.setTimeout(() => this.requestResume(), repeatGuardMs);
    };
    this.document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', reconnect);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('online', reconnect);
      this.pause();
    });
    this.resume();
  }

  select(gameId: number): void {
    const poll = this.polls.get(gameId);
    if (!poll || this.selectedId() === gameId) return;
    this.cancelTune();
    this.selectedId.set(gameId);
    // A replay on a different row may be almost a full poll interval behind.
    // Join it at a fresh offset, after checking for a withdrawal or live takeover.
    if (this.selected()?.guide?.kind === 'replay') {
      // Keep the lineup intact while surfing. Only the final rapid choice
      // needs another read, and it must not play from an old clock sample.
      const wait = this.nextTune - performance.now();
      const tune = () => {
        this.cancelTune();
        this.nextTune = performance.now() + repeatGuardMs;
        this.update(gameId, 'loading');
        this.read(gameId);
      };
      if (wait <= 0 || poll.busy) tune();
      else {
        this.pendingTune.set(gameId);
        this.tuneTimer = window.setTimeout(tune, Math.ceil(wait));
      }
    }
  }

  private cancelTune(): void {
    clearTimeout(this.tuneTimer);
    this.pendingTune.set(null);
  }

  selectLive(stream: LiveStream): void {
    const guide = this.selected()?.guide;
    if (!guide || !guide.live.includes(stream)) return;
    this.polls.get(guide.gameId)?.preference.set(liveSession(stream));
  }

  rejoin(gameId: number, preference?: string): void {
    const poll = this.polls.get(gameId);
    if (!poll) return;
    this.cancelTune();
    this.selectedId.set(gameId);
    if (preference) poll.preference.set(preference);
    poll.stop();
    this.update(gameId, 'loading');
    this.read(gameId);
  }

  rememberPlaying(): void {
    const guide = this.selected()?.guide;
    if (!guide || !this.media()) return;
    try { localStorage.setItem(lastChannelKey, String(guide.gameId)); }
    catch { /* Storage is optional in private or restricted browsers. */ }
  }

  retry(gameId?: number): void {
    const poll = gameId === undefined ? this.roster : this.polls.get(gameId);
    if (this.document.hidden || this.limited() || !poll?.allowRetry()) return;
    if (gameId === undefined) this.readRoster();
    else this.read(gameId);
  }

  ended(): void {
    // A provider may still report the same ended session. Avoid a reload loop.
    const guide = this.selected()?.guide;
    if (guide) this.read(guide.gameId);
  }

  private pause(): void {
    this.cancelTune();
    clearTimeout(this.resumeTimer);
    clearTimeout(this.limitTimer);
    this.roster.cancel();
    this.polls.forEach(poll => poll.stop());
    this.rows.update(rows => rows.map(({ channel }) => ({ channel, status: 'loading', guide: null })));
  }

  private requestResume(): void {
    if (this.document.hidden) return;
    clearTimeout(this.resumeTimer);
    const wait = this.nextResume - performance.now();
    if (wait > 0) {
      this.resumeTimer = window.setTimeout(() => this.requestResume(), Math.ceil(wait));
      return;
    }
    this.nextResume = performance.now() + repeatGuardMs;
    this.resume();
  }

  // The catalogue and all games share one server cooldown. Keep independent
  // media expiries running while waiting and recover with one visible refresh.
  private waitingForQuota(): boolean {
    const wait = this.api.retryInMs();
    if (!wait) return false;
    this.limited.set(true);
    clearTimeout(this.limitTimer);
    this.limitTimer = window.setTimeout(() => this.resume(), Math.min(wait, 2_147_483_647));
    return true;
  }

  private resume(): void {
    if (this.document.hidden || this.waitingForQuota()) return;
    clearTimeout(this.limitTimer);
    clearTimeout(this.resumeTimer);
    this.limited.set(false);
    this.polls.forEach((_, id) => this.read(id));
    this.readRoster();
  }

  private readRoster(): void {
    if (this.document.hidden || this.roster.busy || this.waitingForQuota()) return;
    this.roster.cancel();
    this.roster.request = this.api.channels().subscribe({
      next: catalogue => {
        // A pop-out validates one public catalogue entry and never tunes another game.
        const single = this.viewer.compact;
        const channels = single ? catalogue.filter(c => String(c.gameId) === this.viewer.gameId) : catalogue;
        if (single && channels.length) this.channelIndex.set(catalogue.indexOf(channels[0]));
        if (!single || !channels.length) this.roster.schedule(() => this.readRoster());
        const existing = new Map(this.rows().map(row => [row.channel.gameId, row]));
        const ids = new Set(channels.map(channel => channel.gameId));
        for (const [id, poll] of this.polls) {
          if (ids.has(id)) continue;
          if (this.pendingTune() === id) this.cancelTune();
          poll.stop();
          this.polls.delete(id);
          if (id === this.selectedId()) this.selectedId.set(null);
        }
        this.rows.set(channels.map(channel => ({
          status: 'loading', guide: null, ...existing.get(channel.gameId), channel
        })));
        this.rosterStatus.set('ready');
        for (const { gameId } of channels) {
          if (this.polls.has(gameId)) continue;
          const poll = new ChannelPoll();
          if (single) poll.preference.set(this.viewer.initial.session);
          this.polls.set(gameId, poll);
          this.read(gameId);
        }
        this.chooseInitial();
      },
      error: () => {
        this.rosterStatus.set('unavailable');
        if (!this.waitingForQuota()) this.roster.schedule(() => this.readRoster(), true);
      }
    });
  }

  private read(id: number): void {
    const poll = this.polls.get(id);
    if (!poll || this.document.hidden || poll.busy || this.waitingForQuota()) return;
    if (this.pendingTune() === id) {
      this.update(id, 'loading');
      this.cancelTune();
    }
    poll.cancel();
    const start = performance.now();
    poll.startedAt = start;
    poll.request = this.api.guide(id).subscribe({
      next: guide => {
        const time = instant(guide.serverTime);
        if (guide.version < poll.version || time < poll.serverTime) {
          // Never replace a newer selection or prolong its life with a late read.
          if (!this.rows().find(row => row.channel.gameId === id)?.guide) this.update(id, 'unavailable');
          poll.schedule(() => this.read(id), true);
          return;
        }
        poll.version = guide.version;
        // Estimate network transit for the player clock, but expire conservatively
        // from request start. Repeated server times cannot extend either clock.
        if (time > poll.serverTime) {
          poll.requestedAt = start;
          poll.observedAt = (start + performance.now()) / 2;
        }
        poll.serverTime = time;
        const until = guide.nextTransitionAt ? Math.min(staleMs, instant(guide.nextTransitionAt) - time) : staleMs;
        poll.expiresAt = poll.requestedAt + until;
        const remaining = poll.expiresAt - performance.now();
        clearTimeout(poll.expiry);
        if (remaining <= 0) {
          this.update(id, 'unavailable');
          poll.schedule(() => this.read(id), true);
          return;
        }
        // API order carries no rank. Keep the viewer's choice while eligible,
        // otherwise choose deterministically, independent of response order.
        if (!guide.live.some(item => liveSession(item) === poll.preference())) {
          poll.preference.set(guide.live.map(liveSession).sort()[0]);
        }
        this.update(id, 'ready', guide);
        poll.schedule(() => this.read(id), false, remaining);
        poll.expiry = window.setTimeout(() => {
          // A read begun before the boundary cannot confirm the next program.
          if (poll.startedAt < poll.expiresAt) poll.cancel();
          this.update(id, 'loading');
          this.read(id);
        }, remaining);
      },
      error: error => {
        clearTimeout(poll.expiry);
        this.update(id, 'unavailable');
        if (!this.waitingForQuota()) poll.schedule(() => this.read(id), true);
        if (error instanceof HttpErrorResponse && error.status === 404) {
          if (this.selectedId() === id) this.selectedId.set(null);
          this.readRoster();
        }
      }
    });
  }

  private update(id: number, status: Status, guide: ChannelGuide | null = null): void {
    const observedAt = guide ? this.polls.get(id)?.observedAt : undefined;
    this.rows.update(rows => rows.map(row => row.channel.gameId === id ? { ...row, status, guide, observedAt } : row));
    this.chooseInitial();
  }

  private chooseInitial(): void {
    const rows = this.rows();
    if (this.selectedId() !== null || rows.some(row => row.status === 'loading')) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(lastChannelKey); } catch { /* Use normal tuning order. */ }
    const initial = rows.find(row => String(row.channel.gameId) === saved &&
      (row.guide?.kind === 'live' || row.guide?.kind === 'replay')) ??
      rows.find(row => row.guide?.kind === 'live') ??
      rows.find(row => row.guide?.kind === 'replay') ?? rows.find(row => row.guide) ?? rows[0];
    if (initial) this.selectedId.set(initial.channel.gameId);
  }
}
