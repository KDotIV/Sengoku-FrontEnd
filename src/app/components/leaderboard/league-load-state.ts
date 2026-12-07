import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subscription, timeout, TimeoutError } from 'rxjs';

/** A section owns its request, error and retry independently of neighboring sections. */
export class LeagueLoadState<T> {
  status: 'idle' | 'loading' | 'loaded' | 'error' = 'idle';
  data: T | null = null;
  error = '';
  private pending?: Subscription;
  reset(): void { this.pending?.unsubscribe(); this.status = 'idle'; this.data = null; this.error = ''; }
  load(request: Observable<T>, label: string): void {
    this.reset(); this.status = 'loading';
    this.pending = request.pipe(timeout(20_000)).subscribe({
      next: data => { this.data = data; this.status = 'loaded'; },
      error: error => {
        this.status = 'error';
        this.error = error instanceof TimeoutError ? `${label} took too long to load. Try again.`
          : error instanceof HttpErrorResponse && error.status === 429 ? `Too many requests. Wait a moment, then retry ${label.toLowerCase()}.`
          : error instanceof HttpErrorResponse && error.status === 404 ? `${label} unavailable: this league could not be found.`
          : error instanceof HttpErrorResponse && error.status === 503 ? `${label} could not be loaded because the service is temporarily unavailable. Try again.`
          : `${label} could not be loaded. Try again.`;
      }
    });
  }
}
