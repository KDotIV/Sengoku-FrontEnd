import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, Subscription, timeout, timer } from 'rxjs';
import { TvOperationsService } from '../../services/tv-operations.service';
import {
  OperatorGame, OperatorReceipt, OperatorStatus, OperatorWindow, ScheduleChange, SchedulePreview,
  ScheduleSegment, validRequestId
} from '../../services/tv-operations.models';
import { gameName } from '../../shared/game-catalogue';
import { tvAdminEnabled, tvAdministrator } from '../../shared/tv-admin-enabled';
import { FeedAdminAccess } from '../feeds/admin/feed-admin-access';
import { canAdjust, canTrim, draftChange, stillAdjustable } from './adjustment-draft';

type Review = { requestId: string } & (
  { kind: 'delay'; window: OperatorWindow } | { kind: 'trim' } |
  { kind: 'schedule'; preview: SchedulePreview; expired: boolean }
);

const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric',
  minute: '2-digit', timeZoneName: 'short'
});
// Junes pilot-channels.md identifies two games outside the local artwork catalogue.
const channelNames = new Map([[18, 'Ultimate Marvel vs Capcom 3'], [73221, 'Fatal Fury: City of the Wolves']]);

@Component({
  selector: 'app-tv-admin',
  imports: [FormsModule, RouterLink],
  providers: [FeedAdminAccess],
  templateUrl: './tv-admin.component.html',
  styleUrls: ['../feeds/admin/admin-form.css', './tv-admin.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager
})
export class TvAdminComponent {
  readonly access = inject(FeedAdminAccess);
  private readonly service = inject(TvOperationsService);
  private requests = new Subscription();
  private clockOrigin = 0;
  readonly enabled = tvAdminEnabled();
  readonly allowed = computed(() => this.enabled && this.access.allowed() &&
    !this.access.users.sessionError() && tvAdministrator(this.access.users.account()));
  readonly name = (id: number) => gameName(id, channelNames.get(id));
  readonly validId = validRequestId;
  status?: OperatorStatus;
  selected?: OperatorGame;
  window?: OperatorWindow;
  startShift = 0;
  endShift = 0;
  plan: { title: string; change: ScheduleChange }[] = [];
  review?: Review;
  private expiry?: Subscription;
  reason = '';
  busy = false;
  error = '';
  receipt?: OperatorReceipt;
  lookupId = '';
  unresolved = '';
  private loaded = false;

  constructor() {
    effect(() => {
      const allowed = this.allowed();
      const account = this.access.users.account();
      untracked(() => {
        this.requests.unsubscribe();
        this.requests = new Subscription();
        this.status = this.selected = this.window = this.receipt = undefined;
        this.error = this.lookupId = this.unresolved = '';
        this.busy = this.loaded = false;
        this.clearDraft();
        if (allowed && account) this.reload();
      });
    });
    inject(DestroyRef).onDestroy(() => this.requests.unsubscribe());
  }

  time(value: string): string { return eastern.format(new Date(value)); }
  range(start: string, end: string): string {
    const first = this.time(start), last = this.time(end);
    const date = first.slice(0, first.indexOf(',') + 2);
    return first + ' – ' + (last.startsWith(date) ? last.slice(date.length) : last);
  }

  segment(item: ScheduleSegment): string {
    const label = { plannedLive: 'Scheduled live', gap: 'Gap', reserved: 'Reserved', replay: 'Replay' }[item.kind];
    return item.title ? label + ' · ' + item.title : label;
  }

  get now(): number { return performance.now() + this.clockOrigin; }
  get writable(): boolean {
    return this.allowed() && this.loaded && !this.busy && !this.unresolved &&
      !!this.status?.apiReady && this.status.workerFresh && this.status.synchronized &&
      !this.status.draining && !this.status.halted;
  }
  get canDelay(): boolean {
    const current = this.selected?.current;
    return !!current && !!this.selected?.canMarkDelayed && this.selected.state === 'reserved' && !this.plan.length &&
      this.selected.scheduleRevision > 0 && Date.parse(current.startsAt) + 300_000 <= this.now &&
      this.now < Date.parse(current.endsAt);
  }
  get options(): OperatorWindow[] {
    const game = this.selected;
    return game ? game.windows.filter(w => canAdjust(game, w, this.now)) : [];
  }
  get proposed(): ScheduleChange | string {
    return this.selected && this.window
      ? draftChange(this.selected, this.window, this.startShift, this.endShift, this.now)
      : 'Choose a reservation.';
  }
  get stale(): boolean {
    return this.plan.some(({ change: c }) => {
      const game = this.status?.games.find(g => g.gameId === c.gameId);
      return !game || !stillAdjustable(game, c, this.now);
    });
  }
  get singleTrim(): boolean {
    return this.plan.length === 1 && canTrim(this.plan[0].change, this.now);
  }
  get expired(): boolean {
    return this.review?.kind === 'schedule' &&
      (this.review.expired || this.now >= Date.parse(this.review.preview.expiresAt));
  }
  get canConfirm(): boolean {
    if (!this.review || !this.writable || !this.reason.trim() || this.reason.length > 300 ||
        /[\u0000-\u001f\u007f-\u009f]/.test(this.reason)) return false;
    if (this.review.kind === 'delay') return this.canDelay && this.review.window === this.selected?.current;
    return !this.stale && (this.review.kind === 'trim' ? this.singleTrim : !this.expired);
  }

  select(game: OperatorGame): void {
    if (!this.plan.length && this.selected?.gameId !== game.gameId) this.reason = '';
    this.selected = game;
    this.choose(this.options[0]);
  }
  choose(window?: OperatorWindow): void {
    this.window = window;
    this.startShift = this.endShift = 0;
  }
  private clearDraft(): void {
    this.expiry?.unsubscribe();
    this.plan = [];
    this.reason = '';
    this.review = undefined;
    this.startShift = this.endShift = 0;
  }
  add(): void {
    const change = this.proposed;
    if (!this.writable || this.review || !this.window || typeof change === 'string') return;
    const other = this.plan.filter(p => p.change.gameId !== change.gameId || p.change.airingId !== change.airingId);
    if (other.length >= 32) { this.error = 'Review up to 32 reservations at once.'; return; }
    this.reason = '';
    this.plan = [...other, { title: this.window.title, change }];
    this.error = '';
    this.choose(this.window);
  }
  remove(index: number): void {
    if (this.review || this.busy) return;
    this.plan.splice(index, 1);
    this.reason = '';
  }
  delay(): void {
    if (!this.writable || !this.canDelay || !this.selected?.current) return;
    this.error = '';
    this.review = { kind: 'delay', requestId: crypto.randomUUID(), window: this.selected.current };
  }
  trim(): void {
    if (this.writable && this.singleTrim && !this.stale) this.review = { kind: 'trim', requestId: crypto.randomUUID() };
  }
  cancel(): void {
    this.expiry?.unsubscribe();
    this.review = undefined;
    this.error = this.reason = '';
  }

  recheck(): void {
    this.request(this.access.users.restoreSession(), account => {
      if (tvAdministrator(account)) this.access.denied.set(false);
    }, () => this.error = 'Could not check your session.');
  }
  reload(message = ''): void {
    if (!this.allowed() || this.busy) return;
    this.loaded = false;
    this.expiry?.unsubscribe();
    if (this.review?.kind === 'delay' && !message) this.reason = '';
    this.review = undefined;
    this.error = message;
    this.request(this.service.status(), status => {
      this.status = status;
      this.loaded = true;
      this.clockOrigin = Date.parse(status.serverTime) - performance.now();
      const game = status.games.find(g => g.gameId === this.selected?.gameId) ?? status.games[0];
      if (!this.plan.length && game?.current?.airingId !== this.selected?.current?.airingId) this.reason = '';
      if (game) this.select(game);
      else this.selected = this.window = undefined;
    }, () => this.error = 'Broadcast controls are unavailable. Reload status to check again.');
  }
  preview(): void {
    if (!this.writable || !this.status || this.stale || !this.plan.length || this.review) return;
    this.error = '';
    this.request(this.service.preview({
      expectedVersion: this.status.version, changes: this.plan.map(item => item.change)
    }), preview => {
      this.clockOrigin = Date.parse(preview.serverTime) - performance.now();
      const review: Review = { kind: 'schedule', requestId: crypto.randomUUID(), preview, expired: false };
      this.review = review;
      // Wake the idle review at expiry without polling. Always recheck time at confirmation.
      const wait = Date.parse(preview.expiresAt) - this.now;
      this.expiry = timer(Math.ceil(wait)).subscribe(() => review.expired = true);
      this.requests.add(this.expiry);
    }, error => {
      if (error instanceof HttpErrorResponse && error.status === 409) this.conflict();
      else this.error = 'Preview unavailable. Check the proposed times and reload status.';
    });
  }
  confirm(): void {
    if (!this.canConfirm || !this.review || !this.status || !this.selected) return;
    const { requestId } = this.review;
    const decision = { requestId, reason: this.reason.trim(), confirm: true, expectedVersion: this.status.version };
    const review = this.review;
    const game = this.selected;
    let write: Observable<OperatorReceipt>;
    if (review.kind === 'schedule') {
      const { expectedVersion, changes, previewToken } = review.preview;
      write = this.service.commit({ ...decision, expectedVersion, changes, previewToken });
    } else if (review.kind === 'trim') {
      write = this.service.command({ ...decision, ...this.plan[0].change, action: 'editSlot' });
    } else {
      const { airingId, programId, startsAt, endsAt } = review.window;
      write = this.service.command({
        ...decision, action: 'markDelayed', gameId: game.gameId, airingId, programId,
        expectedScheduleRevision: game.scheduleRevision, originalStartsAt: startsAt, originalEndsAt: endsAt
      });
    }
    this.error = '';
    this.receipt = undefined;
    this.lookupId = requestId;
    this.expiry?.unsubscribe();
    this.request(write, receipt => this.saved(receipt), error => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 409) { this.conflict(requestId); return; }
        if ([400, 413, 415, 429].includes(error.status)) {
          this.review = undefined;
          this.error = error.status === 429 ? 'Request limit reached. Wait before reviewing again.'
            : 'Request rejected. Check your session, reason and times before reviewing again.';
          return;
        }
      }
      // A write may have succeeded even when its response was lost. Only read from here.
      this.review = undefined;
      this.unresolved = requestId;
      this.lookup();
    });
  }
  private conflict(requestId?: string): void {
    const recovery = requestId ? ' Check request ' + requestId + ' under Find my receipt.' : '';
    this.reload('The change conflicted with the current schedule or the preview expired.' + recovery +
      ' Review the latest status before confirming again.');
  }
  private saved(receipt: OperatorReceipt): void {
    this.receipt = receipt;
    this.unresolved = '';
    this.clearDraft();
    this.reload();
  }
  lookup(): void {
    const id = this.unresolved || this.lookupId.trim();
    if (!this.allowed() || this.busy || !validRequestId(id)) return;
    this.receipt = undefined;
    this.error = '';
    this.request(this.service.receipt(id), receipt => {
      if (this.unresolved) this.saved(receipt);
      else this.receipt = receipt;
    }, () => {
      if (this.unresolved) this.reload();
      else this.error = 'No receipt available. Check the request ID and account.';
    });
  }
  private request<T>(source: Observable<T>, success: (data: T) => void, failure: (error: unknown) => void): void {
    if (this.busy) return;
    this.busy = true;
    this.requests.add(source.pipe(timeout(20_000)).subscribe({
      next: data => { this.busy = false; success(data); },
      error: error => { this.busy = false; if (!this.access.reject(error)) failure(error); }
    }));
  }
}
