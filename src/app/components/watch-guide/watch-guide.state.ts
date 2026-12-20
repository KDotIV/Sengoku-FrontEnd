import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ChannelGuide, GuideChannel, LiveStream, LiveWindow } from '../../services/watch-guide.models';
import type { ChannelWeek } from '../../services/watch-week-contract';
import { LiveWindowLocks } from './live-window-locks';
import type { GuideCorrections } from './guide-corrections';
import { WatchGuideService } from '../../services/watch-guide.service';
import { repeatGuardMs, retryDeadline } from '../../shared/public-reads';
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
  windows?: readonly LiveWindow[];
  corrections?: GuideCorrections;
  owner?: LiveWindow;
  clock?: number;
}

const lastChannelKey = 'battleledger.watch-guide.last-game';
const refreshMs = 30_000;
const rosterRefreshMs = 120_000;
const maxPendingGuides = 2;
const staleMs = 60_000;
const instant = (date: string) => parseUtcDate(date)!.getTime(); // Validated by the guide reader.
export const liveSession = (item: LiveStream) => item.provider + ':' + item.sessionId;

// Coalesce duplicate triggers without postponing a programming deadline.
class Poll {
  request?: Subscription;
  private refresh?: number;
  private failures = 0;
  private nextRetry = 0;
  private unavailableUntil = 0;

  deferUnavailable(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 503) {
      const now = Date.now();
      this.unavailableUntil = performance.now() + Math.max(0, (retryDeadline(error.headers, now) ?? now) - now);
    }
  }

  wait(read: () => void): boolean {
    const delay = this.unavailableUntil - performance.now();
    if (delay <= 0) return false;
    clearTimeout(this.refresh);
    this.refresh = window.setTimeout(read, Math.min(Math.ceil(delay), 2_147_483_647));
    return true;
  }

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

  backoff(read: () => void, minimum = 0): void {
    clearTimeout(this.refresh);
    const delay = Math.min(60_000, 5000 * 2 ** this.failures++);
    this.refresh = window.setTimeout(read, Math.max(minimum, delay));
  }

  schedule(read: () => void, delay = refreshMs, remaining = Infinity): void {
    clearTimeout(this.refresh);
    this.failures = 0;
    if (delay < remaining) this.refresh = window.setTimeout(read, delay);
  }
}

class ChannelPoll extends Poll {
  readonly locks: LiveWindowLocks;
  boundary?: number;
  boundaryAt = Infinity;
  clock = -1;
  clockAt = -1;
  nextRecovery = 0;

  constructor(gameId: number) {
    super();
    this.locks = new LiveWindowLocks(gameId);
  }

  get now(): number {
    return this.clock < 0 ? -1 : this.clock + performance.now() - this.clockAt;
  }

  get owner(): LiveWindow | undefined {
    const now = this.now;
    return this.locks.windows.find(w => instant(w.startsAt) <= now && now < instant(w.endsAt));
  }

  get nextBoundary(): number {
    const now = this.now;
    const window = this.locks.windows.find(w => instant(w.endsAt) > now);
    if (!window) return Infinity;
    return instant(window.startsAt) > now ? instant(window.startsAt) : instant(window.endsAt);
  }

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
    clearTimeout(this.boundary);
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
  private visible?: Set<number>;
  private readonly due = new Set<number>();
  private savedId?: number;
  private queueTimer?: number;
  private nextRead = 0;
  private rosterDue = false;
  private rosterValidUntil = 0;
  private nextMissingCheck = 0;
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
      identity: [guide.gameId, 'live', this.selected()?.owner?.airingId ?? liveSession(stream), stream.key].join(':')
    };
    if (guide.kind !== 'replay' || !guide.replay || guide.offsetSeconds === null) return null;
    const { video, startsAt, sourceStartsAt } = guide.replay;
    const source = instant(sourceStartsAt ?? startsAt);
    return {
      provider: video.provider, kind: 'replay', id: video.videoId, offsetSeconds: guide.offsetSeconds,
      validUntil: poll.expiresAt,
      startedAt: poll.observedAt - (poll.serverTime - source),
      identity: [guide.gameId, 'replay', video.provider, video.videoId, source].join(':')
    };
  });

  constructor() {
    const disconnect = this.viewer.onRestriction((id, data) => {
      const poll = this.polls.get(id);
      if (!poll || !poll.locks.merge(data, poll.now, poll.busy)) return;
      if (poll.now < 0) return;
      this.armBoundary(id, poll);
      const row = this.rows().find(item => item.channel.gameId === id);
      const owner = poll.owner;
      if (!row) return;
      const progress = owner && poll.locks.restriction(owner)?.progress;
      const edited = row.corrections !== poll.locks.edits;
      // A peer can announce an extension but cannot renew our own guide.
      // Keep the existing player only through its previously approved expiry.
      const extended = edited && owner && row.owner && owner.airingId === row.owner.airingId &&
        owner.programId === row.owner.programId && instant(owner.startsAt) === instant(row.owner.startsAt) &&
        instant(owner.endsAt) > instant(row.owner.endsAt);
      if (poll.locks.edits?.halted || (row.owner !== owner && !extended) ||
          (row.guide && row.guide.kind !== 'reserved' && progress &&
          (progress.standby || progress.revision !== row.guide.missedStart?.revision))) {
        // The paired window can invalidate playback, never authorize it. Keep
        // the current poll and expiry so a message adds no network traffic.
        this.update(id, 'loading');
      } else if (edited) this.update(id, row.status, row.guide);
    });
    if (!this.viewer.compact) {
      try { this.savedId = Number(localStorage.getItem(lastChannelKey)) || undefined; }
      catch { /* Storage is optional in private or restricted browsers. */ }
    }
    const visibility = () => this.document.hidden ? this.pause() : this.requestResume();
    const reconnect = () => {
      if (this.document.hidden || this.limited()) return;
      // Connectivity events can arrive in bursts.
      clearTimeout(this.resumeTimer);
      this.resumeTimer = window.setTimeout(() => this.requestResume(true), repeatGuardMs);
    };
    this.document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', reconnect);
    inject(DestroyRef).onDestroy(() => {
      disconnect();
      this.document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('online', reconnect);
      this.pause();
    });
    this.resume();
  }

  setVisible(ids: number[]): void {
    this.visible = new Set(ids);
    this.drain();
  }

  // Discover games until the preferred channel is known. After tuning in, only poll
  // the selected game and visible rows. Keep offscreen deadlines in the set.
  private wanted(id: number): boolean {
    return this.selectedId() === null || id === this.selectedId() || !this.visible || this.visible.has(id);
  }

  private enqueue(id: number): void {
    this.due.add(id);
    this.drain();
  }

  private drain(): void {
    clearTimeout(this.queueTimer);
    if (this.document.hidden || !this.due.size || this.waitingForQuota()) return;
    const selected = this.selectedId();
    if (selected !== null && this.due.has(selected)) this.read(selected);
    const next = selected === null && this.savedId && this.due.has(this.savedId)
      ? this.savedId : [...this.due].find(id => this.wanted(id));
    if (next === undefined) return;
    // A slow API should not accumulate a full lineup of pending reads per
    // viewer. The selected channel and its deadlines always go first above.
    const saturated = [...this.polls.values()].filter(poll => poll.busy).length >= maxPendingGuides;
    const delay = saturated ? repeatGuardMs : this.nextRead - performance.now();
    if (delay > 0) {
      this.queueTimer = window.setTimeout(() => this.drain(), Math.ceil(delay));
      return;
    }
    this.read(next);
    if (this.due.size) this.queueTimer = window.setTimeout(() => this.drain(), repeatGuardMs);
  }

  select(gameId: number): void {
    const poll = this.polls.get(gameId);
    if (!poll || this.selectedId() === gameId) return;
    this.cancelTune();
    this.selectedId.set(gameId);
    // A replay on a different row may be almost a full poll interval behind.
    // Join it at a fresh offset, after checking for a withdrawal or live takeover.
    if (this.selected()?.guide?.kind === 'replay' || this.due.has(gameId) || this.selected()?.status !== 'ready') {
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
    this.armBoundary(gameId, poll);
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

  // A disabled game can return 404 on both its guide and its week. One
  // catalogue reconciliation covers all missing games in this refresh cycle.
  refreshMissingChannels(): void {
    if (performance.now() < this.nextMissingCheck) return;
    this.nextMissingCheck = performance.now() + refreshMs;
    this.readRoster();
  }

  ended(): void {
    const row = this.selected();
    if (!row?.guide) return;
    const id = row.channel.gameId;
    if (row.owner) {
      const poll = this.polls.get(id)!;
      // An offline event relinquishes the player, never the slot. A provider
      // repeatedly reporting offline must not generate a tight remount loop.
      this.update(id, 'loading');
      if (poll.nextRecovery > performance.now()) return;
      poll.nextRecovery = performance.now() + refreshMs;
    }
    this.read(id);
  }

  private pause(): void {
    this.cancelTune();
    clearTimeout(this.resumeTimer);
    clearTimeout(this.limitTimer);
    clearTimeout(this.queueTimer);
    this.due.clear();
    this.roster.cancel();
    this.polls.forEach(poll => poll.stop());
    this.rows.update(rows => rows.map(({ channel, owner, windows, corrections }) => ({
      channel, owner, windows, corrections, status: 'loading', guide: null
    })));
  }

  private requestResume(reconnect = false): void {
    if (this.document.hidden) return;
    clearTimeout(this.resumeTimer);
    const wait = this.nextResume - performance.now();
    if (wait > 0) {
      this.resumeTimer = window.setTimeout(() => this.requestResume(reconnect), Math.ceil(wait));
      return;
    }
    this.nextResume = performance.now() + repeatGuardMs;
    this.resume(reconnect);
  }

  // Only retry work that was rejected or came due during the shared cooldown.
  private waitingForQuota(): boolean {
    const wait = this.api.retryInMs();
    if (!wait) return false;
    this.limited.set(true);
    clearTimeout(this.limitTimer);
    this.limitTimer = window.setTimeout(() => {
      if (this.document.hidden || this.waitingForQuota()) return;
      this.limited.set(false);
      this.drain();
      if (this.rosterDue) this.readRoster();
    }, Math.min(wait, 2_147_483_647));
    return true;
  }

  private resume(reconnect = false): void {
    if (this.document.hidden) return;
    clearTimeout(this.limitTimer);
    clearTimeout(this.resumeTimer);
    this.polls.forEach((poll, id) => {
      this.due.add(id);
      if (!poll.locks.windows.length) return;
      this.armBoundary(id, poll);
      const row = this.rows().find(r => r.channel.gameId === id);
      if (!row?.guide || row.owner !== poll.owner) this.update(id, 'loading');
    });
    // Only the roster can survive a short tab switch. Never extend its
    // original deadline or reuse a playback decision on return.
    const remaining = this.rosterValidUntil - performance.now();
    this.rosterDue = this.rosterDue || reconnect || this.viewer.compact || remaining <= 0;
    if (!this.rosterDue) this.roster.schedule(() => this.readRoster(), remaining);
    if (this.waitingForQuota()) return;
    this.limited.set(false);
    this.drain();
    if (this.rosterDue) this.readRoster();
  }

  private readRoster(): void {
    if (this.document.hidden || this.roster.busy) return;
    this.rosterDue = true;
    if (this.waitingForQuota() || this.roster.wait(() => this.readRoster())) return;
    this.rosterDue = false;
    this.rosterValidUntil = 0;
    this.roster.cancel();
    this.roster.request = this.api.channels().subscribe({
      next: catalogue => {
        // A pop-out validates one public catalogue entry and never tunes another game.
        const single = this.viewer.compact;
        const channels = single ? catalogue.filter(c => String(c.gameId) === this.viewer.gameId) : catalogue;
        if (single && channels.length) this.channelIndex.set(catalogue.indexOf(channels[0]));
        this.rosterValidUntil = performance.now() + rosterRefreshMs;
        if (!single || !channels.length) this.roster.schedule(() => this.readRoster(), rosterRefreshMs);
        const existing = new Map(this.rows().map(row => [row.channel.gameId, row]));
        const ids = new Set(channels.map(channel => channel.gameId));
        for (const [id, poll] of this.polls) {
          if (ids.has(id)) continue;
          if (this.pendingTune() === id) this.cancelTune();
          poll.stop();
          this.due.delete(id);
          this.polls.delete(id);
          if (id === this.selectedId()) this.selectedId.set(null);
        }
        this.rows.set(channels.map(channel => ({
          status: 'loading', guide: null, ...existing.get(channel.gameId), channel
        })));
        this.rosterStatus.set('ready');
        for (const { gameId } of channels) {
          if (this.polls.has(gameId)) continue;
          const poll = new ChannelPoll(gameId);
          if (single) poll.preference.set(this.viewer.initial.session);
          this.polls.set(gameId, poll);
          this.due.add(gameId);
        }
        this.drain();
        this.chooseInitial();
      },
      error: error => {
        this.roster.deferUnavailable(error);
        this.rosterStatus.set('unavailable');
        if (this.waitingForQuota()) this.rosterDue = true;
        else this.roster.backoff(() => this.readRoster());
      }
    });
  }

  /** A locked weekly program can prevent playback, but never authorize a player. */
  rememberWeek(week: ChannelWeek, observedAt: number): void {
    const id = week.gameId, poll = this.polls.get(id);
    if (!poll || this.document.hidden) return;
    const windows = week.days[0].programs.filter((item): item is LiveWindow => item.kind === 'plannedLive');
    const changed = this.remember(id, poll, instant(week.serverTime), observedAt, windows);
    const row = this.rows().find(item => item.channel.gameId === id);
    const owner = poll.owner;
    if (!row || (!changed && owner === row.owner)) return;
    // An unchanged lock already vetted the current guide. A weekly refresh
    // is not new playback evidence and must not replay a revision decision.
    if (owner !== row.owner) {
      clearTimeout(poll.expiry);
      this.update(id, 'loading');
      this.enqueue(id);
    } else this.update(id, row.status, row.guide);
  }

  private remember(id: number, poll: ChannelPoll, time: number, observedAt: number,
                   windows: readonly LiveWindow[]): boolean {
    // Advance only on Junes samples. A cached week cannot move a channel clock back.
    if (time + performance.now() - observedAt > poll.now) {
      poll.clock = time;
      poll.clockAt = observedAt;
    }
    const changed = poll.locks.remember(poll.now, windows);
    this.armBoundary(id, poll);
    return changed;
  }

  // Independent of evidence expiry, retries and weekly snapshot replacement.
  private armBoundary(id: number, poll: ChannelPoll): void {
    clearTimeout(poll.boundary);
    const boundary = poll.boundaryAt = poll.nextBoundary;
    if (!Number.isFinite(boundary) || this.document.hidden) return;
    poll.boundary = window.setTimeout(() => {
      poll.stop();
      poll.locks.remember(poll.now, []);
      this.armBoundary(id, poll);
      this.update(id, 'loading');
      this.enqueue(id);
    }, Math.max(1, Math.ceil(boundary - poll.now)));
  }

  private read(id: number): void {
    const poll = this.polls.get(id);
    this.due.delete(id);
    if (!poll || this.document.hidden || poll.busy) return;
    if (this.waitingForQuota()) {
      this.due.add(id);
      return;
    }
    if (poll.wait(() => this.enqueue(id))) return;
    if (this.pendingTune() === id) {
      this.update(id, 'loading');
      this.cancelTune();
    }
    poll.cancel();
    const start = performance.now();
    this.nextRead = start + repeatGuardMs;
    poll.startedAt = start;
    poll.request = this.api.guide(id).subscribe({
      next: guide => {
        const time = instant(guide.serverTime);
        if (guide.version < poll.version || time < poll.serverTime) {
          // Never replace a newer selection or prolong its life with a late read.
          if (poll.locks.edits?.changes.length || guide.corrections?.length ||
              !this.rows().find(row => row.channel.gameId === id)?.guide) this.update(id, 'unavailable');
          poll.backoff(() => this.enqueue(id));
          return;
        }
        const prior = poll.locks.edits;
        if (!poll.locks.reconcile(guide)) {
          clearTimeout(poll.expiry);
          this.update(id, 'unavailable');
          poll.backoff(() => this.enqueue(id));
          return;
        }
        const edits = poll.locks.edits;
        if (edits && ((edits.halted && !prior?.halted) ||
            (edits.changes.length && edits.changes.at(-1)?.version !== prior?.changes.at(-1)?.version))) {
          this.viewer.shareRestriction(id, edits.snapshot);
        }
        // Estimate network transit for the player clock, but expire conservatively
        // from request start. Repeated server times cannot extend either clock.
        if (time > poll.serverTime) {
          poll.requestedAt = start;
          poll.observedAt = (start + performance.now()) / 2;
        }
        poll.serverTime = time;
        this.remember(id, poll, time, poll.observedAt, guide.liveWindow ? [guide.liveWindow] : []);
        const owner = poll.owner;
        const boundary = poll.boundaryAt;
        const edge = boundary - time;
        const until = Math.min(staleMs, edge,
          guide.nextTransitionAt ? instant(guide.nextTransitionAt) - time : Infinity);
        poll.expiresAt = poll.requestedAt + until;
        const remaining = poll.expiresAt - performance.now();
        clearTimeout(poll.expiry);
        if (remaining <= 0 || (owner && !poll.locks.accepts(owner, guide)) ||
            (guide.liveWindow && instant(guide.liveWindow.startsAt) <= time && !owner)) {
          this.update(id, 'unavailable');
          poll.backoff(() => this.enqueue(id));
          return;
        }
        poll.version = guide.version;
        if (owner && guide.missedStart) this.viewer.shareRestriction(id, poll.locks.restriction(owner));
        // API order carries no rank. Keep the viewer's choice while eligible,
        // otherwise choose deterministically, independent of response order.
        if (!guide.live.some(item => liveSession(item) === poll.preference())) {
          poll.preference.set(guide.live.map(liveSession).sort()[0]);
        }
        this.update(id, 'ready', guide);
        poll.schedule(() => this.enqueue(id), refreshMs, remaining);
        poll.expiry = window.setTimeout(() => {
          // A read begun before the boundary cannot confirm the next program.
          if (poll.startedAt < poll.expiresAt) poll.cancel();
          this.update(id, 'loading');
          // The independent ownership timer makes the one fresh read at
          // the server boundary. Expire media early during network transit.
          // A paired correction can move that timer after this response.
          if (until !== edge || poll.boundaryAt !== boundary) this.enqueue(id);
        }, remaining);
      },
      error: error => {
        clearTimeout(poll.expiry);
        poll.deferUnavailable(error);
        this.update(id, 'unavailable');
        if (this.waitingForQuota()) this.due.add(id);
        else {
          // Don't retry every visible row faster during an outage than when
          // healthy. Preserve prompt recovery for the player and first fallback.
          const priority = this.selectedId() ?? this.rows()[0]?.channel.gameId;
          const background = error instanceof HttpErrorResponse && error.status === 503 && id !== priority;
          poll.backoff(() => this.enqueue(id), background ? refreshMs : 0);
        }
        if (error instanceof HttpErrorResponse && error.status === 404) {
          if (this.selectedId() === id && !poll.owner) this.selectedId.set(null);
          this.refreshMissingChannels();
        }
      }
    });
  }

  private update(id: number, status: Status, guide: ChannelGuide | null = null): void {
    const poll = this.polls.get(id)!;
    const observedAt = guide ? poll.observedAt : performance.now();
    const owner = poll.owner, windows = poll.locks.windows;
    this.rows.update(rows => rows.map(row => row.channel.gameId === id ?
      { ...row, status, guide, observedAt, owner, windows, corrections: poll.locks.edits, clock: poll.now } : row));
    this.chooseInitial();
  }

  private chooseInitial(): void {
    const rows = this.rows();
    if (this.selectedId() !== null) return;
    const saved = rows.find(row => row.channel.gameId === this.savedId);
    if (saved?.owner || saved?.guide?.kind === 'live' || saved?.guide?.kind === 'replay') {
      this.selectedId.set(saved.channel.gameId);
      return;
    }
    // Only an unresolved saved game or earlier row can outrank a live feed.
    if (saved?.status === 'loading') return;
    const first = rows.find(row => row.status === 'loading' || row.guide?.kind === 'live');
    if (first?.status === 'loading') return;
    const initial = first ??
      rows.find(row => row.guide?.kind === 'replay') ?? rows.find(row => row.guide) ?? rows[0];
    if (initial) this.selectedId.set(initial.channel.gameId);
  }
}
