import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, finalize, interval, of, switchMap, tap, timer } from 'rxjs';
import { BracketSnapshotService, retryAfterAt, snapshotPollDelay } from '../../services/bracket-snapshot.service';
import { BracketEventChoice, BracketPlayerChoice, BracketSnapshot, BracketWatchResult, SnapshotReply, validWatchId } from '../../services/bracket-snapshot.models';
import { UserService } from '../../services/user.service';
import { apiErrorMessage } from '../../shared/api-error';
import { ReadCooldown } from '../../shared/public-reads';
import { parseUtcDate } from '../../shared/utc-date';
import { SnapshotViewComponent, poolLabel } from './snapshot-view.component';

@Component({
  selector: 'app-bracket-runner',
  imports: [FormsModule, RouterLink, DatePipe, NgTemplateOutlet, SnapshotViewComponent],
  templateUrl: './bracket-runner.component.html',
  styleUrl: './bracket-runner.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class BracketRunnerComponent {
  readonly users = inject(UserService);
  readonly runner = inject(BracketSnapshotService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly utc = parseUtcDate;
  readonly poolLabel = poolLabel;
  private lookupRequest?: Subscription;
  private mutationRequest?: Subscription;
  private readRequest?: Subscription;
  private poll?: Subscription;
  private accountKey: string | undefined;
  private retryAt = 0;
  private postRetryAt = 0;
  private readRetryAt = 0;
  readonly checkCooldown = new ReadCooldown();
  now = Date.now();
  tournamentInput = '';
  events: BracketEventChoice[] = [];
  eventSlug = '';
  playerMode: 'name' | 'id' = 'name';
  playerQuery = '';
  players: BracketPlayerChoice[] = [];
  playerId: number | null = null;
  eventsSearched = false;
  playersSearched = false;
  lookupBusy = false;
  generating = false;
  reading = false;
  watchId = '';
  result: BracketWatchResult | null = null;
  unavailable = false;
  recoveryRequired = false;
  lookupError = '';
  mutationError = '';
  readError = '';
  shareMessage = '';
  pool = 'current';

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => this.openWatch(params.get('watchId')));
    interval(1000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.now = Date.now());
    effect(() => {
      const account = this.users.account();
      const key = account ? `${account.userId}:${account.playerId}` : 'anonymous';
      untracked(() => {
        if (this.accountKey !== undefined && this.accountKey !== key) {
          this.lookupRequest?.unsubscribe();
          const interrupted = this.generating;
          this.mutationRequest?.unsubscribe();
          this.events = []; this.players = []; this.eventSlug = ''; this.playerId = null;
          this.eventsSearched = false; this.playersSearched = false;
          if (interrupted && this.watchId) { this.recoveryRequired = true; this.checkSnapshot(); }
        }
        this.accountKey = key;
      });
    });
    this.destroyRef.onDestroy(() => {
      this.checkCooldown.reset();
      this.stopReads(); this.lookupRequest?.unsubscribe(); this.mutationRequest?.unsubscribe();
    });
  }

  get returnTo(): string { return this.watchId ? `/bracket-runner/${this.watchId}` : '/bracket-runner'; }
  get shareUrl(): string {
    return this.watchId ? new URL(this.router.serializeUrl(this.router.createUrlTree(['/bracket-runner', this.watchId])), document.baseURI).href : '';
  }
  get postWait(): number { return Math.max(0, Math.ceil((this.postRetryAt - this.now) / 1000)); }
  get readWait(): number { return Math.max(0, Math.ceil((this.readRetryAt - this.now) / 1000)); }
  get cooldown(): number {
    const allowed = this.utc(this.result?.refreshAllowedAt)?.getTime() ?? 0;
    return Math.max(this.postWait, 0, Math.ceil((Math.max(allowed, this.retryAt) - this.now) / 1000));
  }
  get canRefresh(): boolean {
    return !!this.users.account() && !!this.watchId && !this.unavailable && !this.generating && !this.reading &&
      !this.recoveryRequired && !this.cooldown && !this.readWait && this.result?.outcome !== 'Refreshing' && !!this.runner.selection(this.watchId);
  }
  get rounds(): BracketSnapshot[] {
    const groups = new Map<number, BracketSnapshot>();
    for (const capture of [...(this.result?.rounds ?? []), ...(this.result?.snapshot ? [this.result.snapshot] : [])]) {
      if (capture.phaseGroupId == null) continue;
      const previous = groups.get(capture.phaseGroupId);
      if (!previous || (this.utc(capture.capturedAt)?.getTime() ?? 0) >= (this.utc(previous.capturedAt)?.getTime() ?? 0)) groups.set(capture.phaseGroupId, capture);
    }
    return [...groups.values()];
  }
  get displayedSnapshot(): BracketSnapshot | null {
    return this.pool === 'current' ? this.result?.snapshot ?? null : this.rounds.find(round => String(round.phaseGroupId) === this.pool) ?? this.result?.snapshot ?? null;
  }
  get currentCapture(): boolean { return this.displayedSnapshot?.snapshotId === this.result?.snapshot?.snapshotId; }

  resetEvents(): void {
    this.lookupRequest?.unsubscribe();
    this.events = []; this.eventSlug = ''; this.eventsSearched = false;
    this.resetPlayers();
  }
  resetPlayers(): void {
    this.lookupRequest?.unsubscribe();
    this.players = []; this.playerId = null; this.playersSearched = false; this.lookupError = '';
  }
  findPlayers(): void {
    if (this.lookupBusy || this.generating || this.postWait || !this.users.account()) return;
    this.resetPlayers();
    const query = this.playerQuery.trim();
    if (!query || this.playerMode === 'id' && (!/^[1-9]\d*$/.test(query) || Number(query) > 2147483647)) {
      this.lookupError = this.playerMode === 'id' ? 'Enter a positive Start.gg player ID.' : 'Enter the exact gamerTag.'; return;
    }
    if (this.eventsSearched && this.events.length > 1 && !this.eventSlug) {
      this.lookupError = 'Choose a game event to find this player.'; return;
    }
    this.lookupBusy = true;
    // Discover the event first, then search the player in its exact scope. Multiple
    // events pause here for an explicit choice; the entered player is retained.
    const eventLookup = this.events.some(event => event.eventSlug === this.eventSlug)
      ? of({ events: this.events, players: [] })
      : this.runner.lookup(this.tournamentInput).pipe(tap(result => {
        this.events = result.events; this.eventsSearched = true;
        this.eventSlug = result.events.length === 1 ? result.events[0].eventSlug : '';
      }));
    this.lookupRequest = eventLookup.pipe(
      switchMap(() => this.eventSlug
        ? this.runner.lookup(this.eventSlug, this.playerMode === 'name' ? { playerName: query } : { startggPlayerId: Number(query) })
        : of(null)),
      finalize(() => this.lookupBusy = false)
    ).subscribe({
        next: result => {
          if (!result) return;
          this.players = result.players; this.playersSearched = true;
          this.playerId = result.players.length === 1 ? result.players[0].startggPlayerId : null;
        },
        error: error => this.lookupFailed(error)
      });
  }
  generate(): void {
    if (this.generating || this.lookupBusy || this.postWait || !this.users.account() || !this.events.some(event => event.eventSlug === this.eventSlug) ||
        !this.players.some(player => player.startggPlayerId === this.playerId)) return;
    this.generating = true; this.mutationError = '';
    this.mutationRequest = this.runner.generate({ eventSlug: this.eventSlug, startggPlayerId: this.playerId! })
      .pipe(finalize(() => this.generating = false)).subscribe({
        next: reply => {
          if (this.watchId === reply.result.watchId) { this.accept(reply); this.schedule(); }
          else void this.router.navigate(['/bracket-runner', reply.result.watchId]);
        },
        error: error => {
          this.postRetryAt = retryAfterAt(error) ?? this.postRetryAt;
          this.mutationError = apiErrorMessage(error, 'Generation could not be confirmed. Keep your selection and use Generate snapshot to retrieve the saved result.');
          if (!(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500) {
            this.mutationError = 'Generation could not be confirmed. Keep your event and player selection, then use Generate snapshot to retrieve the saved result. No request was repeated automatically.';
          }
        }
      });
  }
  refresh(): void {
    if (!this.canRefresh) return;
    const selection = this.runner.selection(this.watchId);
    if (!selection) return;
    this.stopReads(); this.generating = true; this.mutationError = '';
    this.mutationRequest = this.runner.generate(selection, true).pipe(finalize(() => this.generating = false)).subscribe({
      next: reply => { this.accept(reply); this.schedule(); },
      error: error => {
        this.postRetryAt = retryAfterAt(error) ?? this.postRetryAt;
        this.mutationError = apiErrorMessage(error, 'The refresh failed. The previous snapshot is still available.');
        if (!(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500) {
          this.mutationError = 'Refresh could not be confirmed. Check the saved capture time before trying again; the refresh request has not been repeated.';
          this.recoveryRequired = true;
          this.checkSnapshot();
        } else this.schedule();
      }
    });
  }
  checkSnapshot(manual = false): void {
    if (!this.watchId || this.reading || this.unavailable || Date.now() < this.readRetryAt) return;
    if (manual) {
      if (this.generating || this.checkCooldown.active) return;
      this.checkCooldown.start();
    }
    this.poll?.unsubscribe(); this.reading = true; this.readError = '';
    this.readRequest = this.runner.read(this.watchId).pipe(finalize(() => this.reading = false)).subscribe({
      next: reply => { this.accept(reply); this.recoveryRequired = false; this.schedule(); },
      error: error => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.runner.forget(this.watchId); this.result = null; this.unavailable = true;
          this.readError = 'This shared snapshot is unavailable. Check the link or generate a snapshot from an event and player.';
        } else {
          this.readError = 'The saved snapshot could not be checked. Any previous capture remains visible.';
          this.readRetryAt = retryAfterAt(error) ?? 0;
          this.schedule(Math.max(30_000, this.readRetryAt - Date.now()));
        }
      }
    });
  }
  async copyLink(): Promise<void> {
    try { await navigator.clipboard.writeText(this.shareUrl); this.shareMessage = 'Snapshot link copied.'; }
    catch { this.shareMessage = 'Copy the snapshot link from the field below.'; }
  }
  private openWatch(id: string | null): void {
    this.checkCooldown.reset();
    this.stopReads(); this.mutationRequest?.unsubscribe();
    this.watchId = id?.toLowerCase() ?? ''; this.result = null; this.unavailable = false;
    this.readError = ''; this.mutationError = ''; this.shareMessage = ''; this.pool = 'current';
    this.retryAt = 0; this.readRetryAt = 0; this.recoveryRequired = false;
    if (!id) return;
    if (!validWatchId(id)) { this.unavailable = true; this.readError = 'This snapshot link is invalid.'; return; }
    const saved = this.runner.cached(this.watchId);
    if (saved) this.accept(saved);
    this.checkSnapshot();
  }
  private accept(reply: SnapshotReply): void {
    this.result = reply.result;
    this.retryAt = reply.retryAt ?? this.retryAt;
    if (this.pool !== 'current' && !this.rounds.some(round => String(round.phaseGroupId) === this.pool)) this.pool = 'current';
  }
  private schedule(delay?: number): void {
    this.poll?.unsubscribe();
    const wait = delay ?? (this.result ? snapshotPollDelay(this.result) : null);
    if (wait !== null && this.watchId && !this.unavailable) this.poll = timer(wait).subscribe(() => this.checkSnapshot());
  }
  private stopReads(): void { this.poll?.unsubscribe(); this.readRequest?.unsubscribe(); }
  private lookupFailed(error: unknown): void {
    this.postRetryAt = retryAfterAt(error) ?? this.postRetryAt;
    this.lookupError = apiErrorMessage(error, 'Start.gg lookup is unavailable. Please try again.');
  }
}
