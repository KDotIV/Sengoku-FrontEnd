import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subscription, timeout, TimeoutError } from 'rxjs';
import { ReadCooldown, repeatGuardMs, retryAfterAt } from '../../shared/public-reads';

/** A section owns its request, error and retry independently of neighboring sections. */
export class LeagueLoadState<T> {
  status: 'idle' | 'loading' | 'loaded' | 'error' = 'idle';
  data: T | null = null;
  error = '';
  private pending?: Subscription;
  private readonly cooldown = new ReadCooldown();
  get busy(): boolean { return this.status === 'loading' || this.cooldown.active; }

  reset(): void {
    this.pending?.unsubscribe();
    this.cooldown.reset();
    this.status = 'idle';
    this.data = null;
    this.error = '';
  }

  load(request: Observable<T>, label: string): void {
    const repeat = this.status === 'loaded' || this.status === 'error';
    if (this.cooldown.active) return;
    this.reset();
    if (repeat) this.cooldown.start();
    this.status = 'loading';
    this.pending = request.pipe(timeout(20_000)).subscribe({
      next: data => { this.data = data; this.status = 'loaded'; },
      error: error => {
        this.status = 'error';
        if (error instanceof HttpErrorResponse && error.status === 429 && error.headers.has('Retry-After')) {
          const now = Date.now();
          this.cooldown.start(Math.max(repeatGuardMs, (retryAfterAt(error, now) ?? now) - now));
        }
        this.error = error instanceof TimeoutError ? `${label} took too long to load. Try again.`
          : error instanceof HttpErrorResponse && error.status === 429 ? `Too many requests. Wait a moment, then retry ${label.toLowerCase()}.`
          : error instanceof HttpErrorResponse && error.status === 404 ? `${label} unavailable: this league could not be found.`
          : error instanceof HttpErrorResponse && error.status === 503 ? `${label} could not be loaded because the service is temporarily unavailable. Try again.`
          : `${label} could not be loaded. Try again.`;
      }
    });
  }
}
