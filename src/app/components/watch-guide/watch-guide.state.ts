import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ChannelGuide, GuideChannel, LiveStream } from '../../services/watch-guide.models';
import { WatchGuideService } from '../../services/watch-guide.service';
import { parseUtcDate } from '../../shared/utc-date';
import type { WatchGuideMedia } from './watch-guide-player.component';

type Status = 'loading' | 'ready' | 'unavailable';
export interface GuideRow {
  channel: GuideChannel;
  status: Status;
  guide: ChannelGuide | null;
}

const refreshMs = 30_000;
const staleMs = 60_000;
const instant = (date: string) => parseUtcDate(date)!.getTime(); // Validated by the guide reader.
const session = (item: LiveStream) => item.provider + ':' + item.sessionId;

// A new request cancels an obsolete read but never extends an existing expiry.
class Poll {
  request?: Subscription;
  private refresh?: number;
  private failures = 0;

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
  version = -1;
  serverTime = -1;
  observedAt = -1;
  readonly preference = signal<string | undefined>(undefined);
  revision = 0;

  stop(): void {
    this.cancel();
    clearTimeout(this.expiry);
  }
}

/** Scoped to the connected page. The preview has no subscriptions or provider traffic. */
@Injectable()
export class WatchGuideState {
  private readonly api = inject(WatchGuideService);
  private readonly document = inject(DOCUMENT);
  private readonly roster = new Poll();
  private readonly polls = new Map<number, ChannelPoll>();
  private readonly selectedId = signal<number | null>(null);
  readonly rows = signal<GuideRow[]>([]);
  readonly rosterStatus = signal<Status>('loading');
  readonly selected = computed(() => this.rows().find(row => row.channel.gameId === this.selectedId()) ?? null);
  readonly live = computed(() => {
    const guide = this.selected()?.guide;
    if (guide?.kind !== 'live') return null;
    const preferred = this.polls.get(guide.gameId)?.preference();
    return guide.live.find(item => session(item) === preferred) ?? null;
  });
  readonly media = computed<WatchGuideMedia | null>(() => {
    const guide = this.selected()?.guide;
    if (!guide) return null;
    const stream = this.live();
    if (stream) return {
      provider: stream.provider, kind: 'live', id: stream.key, offsetSeconds: 0,
      identity: [guide.gameId, 'live', session(stream), stream.key].join(':')
    };
    if (guide.kind !== 'replay' || !guide.replay || guide.offsetSeconds === null) return null;
    const { video, startsAt } = guide.replay;
    return {
      provider: video.provider, kind: 'replay', id: video.videoId, offsetSeconds: guide.offsetSeconds,
      identity: [guide.gameId, 'replay', video.provider, video.videoId, instant(startsAt), this.polls.get(guide.gameId)?.revision].join(':')
    };
  });

  constructor() {
    const visibility = () => this.document.hidden ? this.pause() : this.resume();
    const reconnect = () => this.resume();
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
    this.selectedId.set(gameId);
    // A replay on a different row may be almost a full poll interval behind.
    // Join it at a fresh offset, after checking for a withdrawal or live takeover.
    if (this.selected()?.guide?.kind === 'replay') {
      poll.stop();
      this.update(gameId, 'loading');
      this.read(gameId);
    }
  }

  selectLive(stream: LiveStream): void {
    const guide = this.selected()?.guide;
    if (!guide || !guide.live.includes(stream)) return;
    this.polls.get(guide.gameId)?.preference.set(session(stream));
  }

  retry(gameId?: number): void {
    if (gameId === undefined) this.readRoster();
    else this.read(gameId);
  }

  rejoin(): void {
    const guide = this.selected()?.guide;
    if (guide?.kind === 'replay') this.read(guide.gameId, true);
  }

  ended(): void {
    // A provider may still report the same ended session. Avoid a reload loop.
    const guide = this.selected()?.guide;
    if (guide) this.read(guide.gameId);
  }

  private pause(): void {
    this.roster.cancel();
    this.polls.forEach(poll => poll.stop());
    this.rows.update(rows => rows.map(({ channel }) => ({ channel, status: 'loading', guide: null })));
  }

  private resume(): void {
    if (this.document.hidden) return;
    this.polls.forEach((_, id) => this.read(id));
    this.readRoster();
  }

  private readRoster(): void {
    if (this.document.hidden) return;
    this.roster.cancel();
    this.roster.request = this.api.channels().subscribe({
      next: channels => {
        this.roster.schedule(() => this.readRoster());
        const existing = new Map(this.rows().map(row => [row.channel.gameId, row]));
        const ids = new Set(channels.map(channel => channel.gameId));
        for (const [id, poll] of this.polls) {
          if (ids.has(id)) continue;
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
          this.polls.set(gameId, new ChannelPoll());
          this.read(gameId);
        }
        this.chooseInitial();
      },
      error: () => {
        this.rosterStatus.set('unavailable');
        this.roster.schedule(() => this.readRoster(), true);
      }
    });
  }

  private read(id: number, rejoin = false): void {
    const poll = this.polls.get(id);
    if (!poll || this.document.hidden) return;
    poll.cancel();
    const start = performance.now();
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
        // An identical timestamp cannot renew the original freshness lease.
        if (time > poll.serverTime) poll.observedAt = start;
        poll.serverTime = time;
        const until = guide.nextTransitionAt ? Math.min(staleMs, instant(guide.nextTransitionAt) - time) : staleMs;
        const remaining = until - (performance.now() - poll.observedAt);
        clearTimeout(poll.expiry);
        if (remaining <= 0) {
          this.update(id, 'unavailable');
          poll.schedule(() => this.read(id), true);
          return;
        }
        if (rejoin) poll.revision++;
        // API order carries no rank. Keep the viewer's choice while eligible,
        // otherwise choose deterministically, independent of response order.
        if (!guide.live.some(item => session(item) === poll.preference())) {
          poll.preference.set(guide.live.map(session).sort()[0]);
        }
        this.update(id, 'ready', guide);
        poll.schedule(() => this.read(id), false, remaining);
        poll.expiry = window.setTimeout(() => {
          this.update(id, 'loading');
          this.read(id);
        }, remaining);
      },
      error: error => {
        clearTimeout(poll.expiry);
        this.update(id, 'unavailable');
        poll.schedule(() => this.read(id), true);
        if (error instanceof HttpErrorResponse && error.status === 404) {
          if (this.selectedId() === id) this.selectedId.set(null);
          this.readRoster();
        }
      }
    });
  }

  private update(id: number, status: Status, guide: ChannelGuide | null = null): void {
    this.rows.update(rows => rows.map(row => row.channel.gameId === id ? { ...row, status, guide } : row));
    this.chooseInitial();
  }

  private chooseInitial(): void {
    const rows = this.rows();
    if (this.selectedId() !== null || rows.some(row => row.status === 'loading')) return;
    const initial = rows.find(row => row.guide?.kind === 'live') ??
      rows.find(row => row.guide?.kind === 'replay') ?? rows.find(row => row.guide) ?? rows[0];
    if (initial) this.selectedId.set(initial.channel.gameId);
  }
}
