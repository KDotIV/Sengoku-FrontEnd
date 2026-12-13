import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { Subscription } from 'rxjs';
import { WatchGuideService } from '../../services/watch-guide.service';
import type { ChannelWeek } from '../../services/watch-week-contract';
import { repeatGuardMs, retryDeadline } from '../../shared/public-reads';
import { weekListings } from './channel-listing';

export interface WeeklyListing {
  status: 'loading' | 'unavailable' | 'missing' | 'ready';
  week?: ChannelWeek;
  observedAt?: number;
  plan: ReturnType<typeof weekListings>;
}

interface Refresh {
  due: number;
  revision: number;
  serverTime: number;
  failures: number;
}

/** Page-scoped, display-only projection. One staggered queue for all visible rows. */
@Injectable()
export class ChannelWeekState {
  private readonly api = inject(WatchGuideService);
  private readonly document = inject(DOCUMENT);
  readonly enabled = this.api.weekEnabled;
  readonly listings = signal<ReadonlyMap<number, WeeklyListing>>(new Map());
  private readonly refresh = new Map<number, Refresh>();
  private preferred?: number;
  private refreshRoster?: () => void;
  private active?: number;
  private nextRosterRefresh = 0;
  private request?: Subscription;
  private timer?: number;
  private nextRead = 0;

  constructor() {
    if (!this.enabled) return;
    const visibility = () => {
      this.stop();
      this.listings.set(new Map());
      for (const entry of this.refresh.values()) {
        if (!entry.failures) entry.due = 0;
      }
      this.schedule();
    };
    this.document.addEventListener('visibilitychange', visibility);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', visibility);
      this.stop();
    });
  }

  show(ids: number[], preferred?: number, refreshRoster?: () => void): void {
    if (!this.enabled) return;
    this.preferred = preferred;
    this.refreshRoster = refreshRoster;
    for (const id of this.refresh.keys()) {
      if (ids.includes(id)) continue;
      if (this.active === id) this.stop();
      this.refresh.delete(id);
      this.listings.update(items => {
        const next = new Map(items);
        next.delete(id);
        return next;
      });
    }
    for (const id of ids) {
      if (!this.refresh.has(id)) this.refresh.set(id, { due: 0, revision: 0, serverTime: 0, failures: 0 });
    }
    this.schedule();
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.request?.unsubscribe();
    this.active = undefined;
  }

  private schedule(): void {
    clearTimeout(this.timer);
    if (this.document.hidden || this.active !== undefined || !this.refresh.size) return;
    const now = performance.now();
    const due = Math.min(...Array.from(this.refresh.values(), entry => entry.due));
    const delay = Math.max(this.api.retryInMs(), Math.max(this.nextRead, due) - now);
    this.timer = window.setTimeout(() => this.read(), Math.min(2_147_483_647, Math.ceil(delay)));
  }

  private read(): void {
    const now = performance.now();
    const due = [...this.refresh].filter(([, entry]) => entry.due <= now);
    const target = due.find(([id]) => id === this.preferred) ?? due[0];
    if (!target || this.document.hidden || this.api.retryInMs() || now < this.nextRead) {
      this.schedule();
      return;
    }
    const [id, entry] = target;
    this.active = id;
    this.nextRead = now + repeatGuardMs;
    const finish = (item: WeeklyListing) => {
      this.listings.update(items => new Map(items).set(id, item));
      this.active = undefined;
      this.schedule();
    };
    const failed = (error?: unknown) => {
      const status = error instanceof HttpErrorResponse ? error.status : undefined;
      const backoff = Math.min(300_000, 30_000 * 2 ** entry.failures++);
      const clock = Date.now();
      const advice = error instanceof HttpErrorResponse && status === 503
        ? (retryDeadline(error.headers, clock) ?? clock) - clock : 0;
      const delay = status === 404 ? 300_000 : status === 429 ? this.api.retryInMs() || 60_000 : backoff;
      entry.due = performance.now() + Math.max(delay, advice);
      finish({ status: status === 404 ? 'missing' : 'unavailable', plan: [] });
      if (status === 404 && performance.now() >= this.nextRosterRefresh) {
        this.nextRosterRefresh = performance.now() + 30_000;
        this.refreshRoster?.();
      }
    };
    this.request = this.api.week(id).subscribe({
      next: week => {
        const serverTime = Date.parse(week.serverTime);
        const observedAt = (now + performance.now()) / 2;
        const deadline = observedAt + (Date.parse(week.nextRefreshAt) - serverTime);
        if (week.scheduleRevision < entry.revision || serverTime <= entry.serverTime ||
            deadline <= performance.now()) {
          failed();
          return;
        }
        entry.revision = week.scheduleRevision;
        entry.serverTime = serverTime;
        entry.due = deadline;
        entry.failures = 0;
        finish({ status: 'ready', week, observedAt, plan: weekListings(week) });
      },
      error: failed
    });
  }
}
