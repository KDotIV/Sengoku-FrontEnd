import { Directive, inject, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subscription, timeout } from 'rxjs';
import { FeedAdminAccess } from './feed-admin-access';
import { apiErrorMessage } from '../../../shared/api-error';

/** Shared write recovery: retain the draft, read first, and require explicit review.
 * A successful calendar write only returns an ID, so every save reloads its version. */
@Directive()
export abstract class AdminEditor<D, R extends { id: string | number; version: number; name: string }> implements OnInit, OnDestroy {
  readonly access = inject(FeedAdminAccess);
  protected requests = new Subscription();
  abstract draft: D;
  items: R[] = [];
  selected: R | null = null;
  latest: R | null = null;
  busy = false;
  error = '';
  notice = '';
  reviewRequired = false;
  recovered = false;
  query = '';
  private savedId?: R['id'];
  protected abstract read(): Observable<R[]>;
  protected abstract copy(record: R): D;
  protected abstract empty(): D;
  protected abstract write(): Observable<{ id: R['id'] }>;
  abstract validate(): string;
  ngOnInit(): void { this.reload(); }
  ngOnDestroy(): void { this.requests.unsubscribe(); }
  get canWrite(): boolean { return this.access.allowed() && !this.busy && !this.reviewRequired; }
  get visibleItems(): R[] { return this.items.filter(item => item.name.toLowerCase().includes(this.query.trim().toLowerCase())); }
  select(item: R): void {
    if (!this.canWrite) return;
    this.selected = item; this.draft = this.copy(item); this.error = this.notice = ''; this.latest = null;
  }
  startNew(): void {
    if (!this.canWrite) return;
    this.selected = null; this.draft = this.empty(); this.error = this.notice = ''; this.latest = null;
  }
  reload(savedId?: R['id']): void {
    if (!this.access.allowed() || this.busy) return;
    this.savedId = savedId ?? this.savedId;
    this.busy = true; this.recovered = false;
    this.requests.add(this.read().pipe(timeout(20_000)).subscribe({
      next: items => {
        this.items = items; this.busy = false; this.recovered = true;
        if (this.savedId !== undefined) {
          const saved = items.find(item => item.id === this.savedId);
          if (saved) {
            this.selected = saved; this.draft = this.copy(saved); this.latest = null;
            this.reviewRequired = false; this.notice = 'Saved. The current version has been loaded.';
            this.savedId = undefined;
          } else { this.error = 'The saved item could not be found. Reload before making another change.'; }
        } else if (this.selected) {
          this.latest = items.find(item => item.id === this.selected!.id) ?? null;
          if (!this.latest || this.latest.version !== this.selected.version) this.reviewRequired = true;
        }
      },
      error: error => {
        this.busy = false; this.access.reject(error);
        this.error = apiErrorMessage(error, 'The current list could not be loaded. Reload before making a change.', 'feed-admin');
        this.reviewRequired = true;
      }
    }));
  }
  save(): void {
    if (!this.canWrite) return;
    this.error = this.validate(); if (this.error) return;
    this.busy = true; this.notice = '';
    this.requests.add(this.write().pipe(timeout(30_000)).subscribe({
      next: saved => { this.busy = false; this.reviewRequired = true; this.reload(saved.id); },
      error: error => this.failedWrite(error)
    }));
  }
  protected failedWrite(error: unknown): void {
    this.busy = false;
    if (this.access.reject(error)) return;
    this.error = apiErrorMessage(error, 'Save could not be confirmed. Review the current list before trying again.', 'feed-admin');
    // Validation and throttling reject a write. Conflicts and ambiguous outcomes need a fresh read.
    if (!(error instanceof HttpErrorResponse) || [0, 404, 409].includes(error.status) || error.status >= 500) {
      this.reviewRequired = true; this.reload();
    }
  }
  keepDraft(): void {
    if (!this.access.allowed() || this.busy || !this.recovered || this.savedId !== undefined || (this.selected && !this.latest)) return;
    if (this.latest) { this.selected = this.latest; this.rebase(this.latest); }
    this.reviewRequired = false; this.error = ''; this.notice = 'Draft retained. Review it, then save explicitly.';
  }
  useSaved(): void {
    if (!this.access.allowed() || this.busy || !this.recovered) return;
    this.savedId = undefined;
    this.reviewRequired = false;
    if (this.latest) this.select(this.latest); else this.startNew();
  }
  protected rebase(_latest: R): void { /* Fields stay in the draft; subclasses enforce immutable fields. */ }
}
