import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, defer, map, of, tap, throwError, timeout } from 'rxjs';
import { environment } from '../../environments/environment-api';
import { normalizeSnapshotSlug } from '../shared/startgg-url';
import { parseUtcDate } from '../shared/utc-date';
import { UserService } from './user.service';
import { BracketLookupResult, BracketSelection, BracketWatchResult, SnapshotReply, terminalSnapshot, validWatchId } from './bracket-snapshot.models';

const route = '/players/BracketRunner';
const storageKey = 'sengoku.snapshot-selections.v1';

export function retryAfterAt(error: unknown, now = Date.now()): number | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 429) return null;
  const value = error.headers.get('Retry-After');
  if (value && /^\d+$/.test(value)) return now + Number(value) * 1000;
  const date = value ? Date.parse(value) : NaN;
  return Number.isFinite(date) ? Math.max(now, date) : now + 60_000;
}

export function snapshotPollDelay(result: BracketWatchResult, now = Date.now()): number | null {
  if (result.outcome === 'Refreshing') return 5000;
  if (terminalSnapshot(result.snapshot)) return null;
  const due = parseUtcDate(result.nextCheckAt)?.getTime();
  return due == null ? 15_000 : Math.max(5000, Math.min(30_000, due - now));
}

function watchResult(value: unknown): value is BracketWatchResult {
  const item = value as Partial<BracketWatchResult> | null;
  return !!item && typeof item.watchId === 'string' && validWatchId(item.watchId) &&
    ['Cached', 'Refreshing', 'Cooldown'].includes(item.outcome ?? '') && Array.isArray(item.rounds) &&
    (item.snapshot === null || !!item.snapshot && Array.isArray(item.snapshot.players) && Array.isArray(item.snapshot.path));
}

@Injectable({ providedIn: 'root' })
export class BracketSnapshotService {
  private readonly captures = new Map<string, SnapshotReply>();
  constructor(private readonly http: HttpClient, private readonly users: UserService) {}

  lookup(slug: string, player?: { playerName: string } | { startggPlayerId: number }): Observable<BracketLookupResult> {
    return defer(() => {
      if (!this.users.account()) throw new Error('Sign in to find an event or player.');
      return this.users.protectedPost<BracketLookupResult>(`${route}/Lookup`, {
        tournamentSlug: normalizeSnapshotSlug(slug, !!player), ...player
      }).pipe(timeout(100_000));
    });
  }

  generate(selection: BracketSelection, forceRefresh = false): Observable<SnapshotReply> {
    return defer(() => {
      if (!this.users.account()) throw new Error('Sign in to generate or refresh a snapshot.');
      if (!Number.isSafeInteger(selection.startggPlayerId) || selection.startggPlayerId <= 0 || selection.startggPlayerId > 2147483647) {
        throw new Error('Choose a valid Start.gg player.');
      }
      const target = { ...selection, eventSlug: normalizeSnapshotSlug(selection.eventSlug, true) };
      return this.users.protectedPost<BracketWatchResult>(`${route}/Snapshots`, { ...target, forceRefresh }).pipe(
        timeout(100_000),
        map(result => ({ result, retryAt: null } as SnapshotReply)),
        catchError(error => {
          if (error instanceof HttpErrorResponse && [429, 503].includes(error.status) && watchResult(error.error)) {
            return of({ result: error.error, retryAt: retryAfterAt(error) });
          }
          return throwError(() => error);
        }),
        map(reply => this.remember(reply)),
        tap(reply => this.saveSelection(reply.result.watchId, target))
      );
    });
  }

  read(watchId: string): Observable<SnapshotReply> {
    return defer(() => {
      if (!validWatchId(watchId)) throw new Error('This snapshot link is invalid.');
      // Public reads never acquire CSRF, require a session, or trigger an upstream refresh.
      return this.http.get<BracketWatchResult>(`${environment.apiUrl}${route}/Snapshots/${watchId}`).pipe(
        timeout(30_000), map(result => {
          if (result.watchId !== watchId) throw new Error('The snapshot response did not match this link.');
          return this.remember({ result, retryAt: null });
        })
      );
    });
  }

  cached(watchId: string): SnapshotReply | undefined { return this.captures.get(watchId); }
  forget(watchId: string): void { this.captures.delete(watchId); }

  selection(watchId: string): BracketSelection | null {
    const snapshot = this.cached(watchId)?.result.snapshot;
    if (snapshot) return { eventSlug: snapshot.eventSlug, startggPlayerId: snapshot.startggPlayerId };
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}')[watchId];
      if (saved && Number.isSafeInteger(saved.startggPlayerId) && saved.startggPlayerId > 0 && saved.startggPlayerId <= 2147483647) {
        return { eventSlug: normalizeSnapshotSlug(saved.eventSlug, true), startggPlayerId: saved.startggPlayerId };
      }
    } catch { /* Storage is optional and never trusted as account identity. */ }
    return null;
  }

  private remember(reply: SnapshotReply): SnapshotReply {
    if (!watchResult(reply.result)) throw new Error('The snapshot could not be read. Try checking the saved snapshot again.');
    const previous = this.captures.get(reply.result.watchId);
    const result = { ...reply.result };
    // Refreshing or failed captures must never remove the last successful cards.
    if (!result.snapshot && previous?.result.snapshot) {
      result.snapshot = previous.result.snapshot;
      if (!result.rounds.length) result.rounds = previous.result.rounds;
    }
    const next = { result, retryAt: reply.retryAt ?? previous?.retryAt ?? null };
    this.captures.delete(result.watchId);
    this.captures.set(result.watchId, next);
    if (this.captures.size > 10) this.captures.delete(this.captures.keys().next().value!);
    return next;
  }

  private saveSelection(watchId: string, selection: BracketSelection): void {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}');
      const entries = Object.entries(saved).filter(([id]) => validWatchId(id) && id !== watchId).slice(-9);
      sessionStorage.setItem(storageKey, JSON.stringify(Object.fromEntries([...entries, [watchId, selection]])));
    } catch { /* The public watch URL remains usable without storage. */ }
  }
}
