import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { defer, finalize, Observable, share, tap } from 'rxjs';

export const repeatGuardMs = 400;

/** A short guard for an explicit reload button. Reset when its view or user changes. */
export class ReadCooldown {
  private timer?: number;
  get active(): boolean { return this.timer !== undefined; }

  start(ms = repeatGuardMs): void {
    this.reset();
    this.timer = window.setTimeout(() => this.timer = undefined, Math.min(ms, 2_147_483_647));
  }

  reset(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}

export function retryAfterAt(error: unknown, now = Date.now()): number | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 429) return null;
  return retryDeadline(error.headers, now) ?? now + 60_000;
}

export function retryDeadline(headers: HttpHeaders, now: number): number | null {
  const value = headers.get('Retry-After')?.trim();
  if (value && /^\d+$/.test(value)) {
    const until = now + Number(value) * 1000;
    if (Number.isSafeInteger(until)) return until;
  }
  const date = value?.endsWith('GMT') ? Date.parse(value) : NaN;
  return Number.isFinite(date) ? Math.max(now, date) : null;
}

type ReadOptions = {
  params?: HttpParams;
  headers?: HttpHeaders;
  withCredentials?: false;
  credentials?: 'omit';
  timeout?: number;
};

/**
 * One instance per public API group, with fixed request options per endpoint.
 * Share only overlapping JSON GETs. The last unsubscribe aborts the request.
 * Never use for account data, post-write reconciliation or mutations.
 */
export class PublicReads {
  private readonly pending = new Map<string, Observable<unknown>>();
  private retryAt = 0;

  constructor(private readonly http: HttpClient, private readonly respectGroupLimit = false) {}

  retryInMs(): number { return Math.max(0, Math.ceil(this.retryAt - performance.now())); }

  get<T>(url: string, options: ReadOptions = {}): Observable<T> {
    return defer(() => {
      const key = url + '?' + (options.params?.toString() ?? '');
      const active = this.pending.get(key);
      if (active) return active as Observable<T>;
      const remaining = this.retryInMs();
      if (remaining) throw new HttpErrorResponse({
        status: 429, statusText: 'Too Many Requests',
        headers: new HttpHeaders({ 'Retry-After': String(Math.ceil(remaining / 1000)) })
      });

      const clear = () => {
        if (this.pending.get(key) === request) this.pending.delete(key);
      };
      const request: Observable<T> = this.http.get<T>(url, options).pipe(
        // Remove before notifying subscribers so a follow-up read is fresh.
        tap({
          next: clear,
          error: error => {
            clear();
            if (!this.respectGroupLimit) return;
            const now = Date.now();
            const until = retryAfterAt(error, now);
            if (until !== null) this.retryAt = Math.max(this.retryAt, performance.now() + (until - now));
          }
        }),
        finalize(clear),
        share()
      );
      this.pending.set(key, request);
      return request;
    });
  }
}
