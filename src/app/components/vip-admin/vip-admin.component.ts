import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, timeout } from 'rxjs';
import { FeedAdminAccess } from '../feeds/admin/feed-admin-access';
import { AdminReviewComponent } from '../feeds/admin/admin-review.component';
import { VipSourcesService } from '../../services/vip-sources.service';
import { VipSource, VipChannel } from '../../services/vip-sources.models';
import { vipValidation } from './vip-validation';
import { ReadCooldown } from '../../shared/public-reads';

@Component({
  selector: 'app-vip-admin', imports: [FormsModule, RouterLink, AdminReviewComponent], providers: [FeedAdminAccess],
  templateUrl: './vip-admin.component.html',
  styleUrls: ['../feeds/admin/admin-form.css', './vip-admin.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager
})
export class VipAdminComponent {
  readonly access = inject(FeedAdminAccess);
  private readonly service = inject(VipSourcesService);
  private requests = new Subscription();
  items: VipSource[] = [];
  channels: VipChannel[] = [];
  channelsLoaded = false;
  channelsBusy = false;
  readonly channelCooldown = new ReadCooldown();
  channelsError = '';
  selected: VipSource | null = null;
  latest: VipSource | null = null;
  draft = this.empty();
  query = '';
  busy = false;
  loaded = false;
  checking = false;
  reviewRequired = false;
  recovered = false;
  error = '';
  notice = '';
  disableConfirmation = false;
  private reviewKey = '';
  private savedKey = '';
  readonly days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  constructor() {
    effect(() => {
      const allowed = this.access.allowed();
      const account = this.access.users.account();
      untracked(() => {
        this.requests.unsubscribe(); this.requests = new Subscription();
        this.channelCooldown.reset();
        this.items = []; this.channels = []; this.selected = this.latest = null;
        this.draft = this.empty(); this.query = this.error = this.notice = this.channelsError = '';
        this.busy = this.loaded = this.checking = this.reviewRequired = this.recovered = false;
        this.channelsLoaded = this.channelsBusy = this.disableConfirmation = false;
        this.reviewKey = this.savedKey = '';
        if (allowed && account) { this.reload(); this.loadChannels(); }
      });
    });
    inject(DestroyRef).onDestroy(() => { this.channelCooldown.reset(); this.requests.unsubscribe(); });
  }
  private empty(): VipSource {
    return { key: '', name: '', kind: 'twitch', externalId: '', timeZone: 'UTC', enabled: false, windows: [], version: 0 };
  }
  get canWrite(): boolean { return this.access.allowed() && this.loaded && !this.busy && !this.reviewRequired; }
  get awaitingSavedRead(): boolean { return !!this.savedKey; }
  get canKeepDraft(): boolean { return this.recovered && !this.busy && !this.savedKey && (!this.selected || !!this.latest); }
  get visibleItems(): VipSource[] {
    const query = this.query.trim().toLowerCase();
    return this.items.filter(item => [item.name, item.key, item.externalId].some(value => value.toLowerCase().includes(query)));
  }
  select(item: VipSource): void {
    if (!this.canWrite) return;
    this.selected = structuredClone(item); this.draft = structuredClone(item); this.latest = null;
    this.error = this.notice = this.reviewKey = ''; this.disableConfirmation = false;
  }
  startNew(): void {
    if (!this.canWrite) return;
    this.selected = this.latest = null; this.draft = this.empty();
    this.error = this.notice = this.reviewKey = ''; this.disableConfirmation = false;
  }
  reload(): void {
    if (!this.access.allowed() || this.busy) return;
    this.busy = true; this.recovered = false;
    this.requests.add(this.service.list().pipe(timeout(20_000)).subscribe({
      next: items => {
        this.items = items; this.loaded = true; this.busy = false; this.recovered = true;
        const key = this.savedKey || this.reviewKey || this.selected?.key;
        this.latest = items.find(item => item.key === key) ?? null;
        if (this.savedKey) {
          if (this.latest) {
            this.reviewRequired = false; this.savedKey = ''; this.select(this.latest);
            this.notice = 'Saved. The current source and version have been loaded.';
          } else { this.reviewRequired = true; this.error = 'The saved source is not in the current list. Reload before making another change.'; }
        } else if (this.selected && (!this.latest || this.latest.version !== this.selected.version)) {
          this.reviewRequired = true; this.reviewKey = this.selected.key;
        } else if (!this.reviewRequired) this.error = '';
      },
      error: error => {
        this.busy = false; this.recovered = false; this.access.reject(error);
        this.error = this.errorMessage(error, 'The VIP registry could not be loaded. Reload before making changes.');
        this.reviewRequired = !!this.selected || !!this.reviewKey || !!this.savedKey;
        if (!this.reviewRequired) this.loaded = false;
      }
    }));
  }
  reloadChannels(): void {
    if (!this.access.allowed() || this.channelsBusy || this.channelCooldown.active) return;
    this.channelCooldown.start();
    this.loadChannels();
  }
  loadChannels(): void {
    if (!this.access.allowed() || this.channelsBusy) return;
    this.channelsBusy = true; this.channelsError = '';
    this.requests.add(this.service.channels().pipe(timeout(15_000)).subscribe({
      next: channels => { this.channels = channels; this.channelsLoaded = true; this.channelsBusy = false; },
      error: () => {
        this.channelsBusy = false; this.channelsLoaded = false; this.channels = [];
        this.channelsError = 'Game options are unavailable. Existing game IDs are retained; use Unknown game for an unassigned window, or reload options.';
      }
    }));
  }
  hasChannel(id: number): boolean { return this.channels.some(channel => channel.gameId === id); }
  addWindow(): void {
    if (this.canWrite && this.draft.windows.length < 21) this.draft.windows.push({ dayOfWeek: 0, startsAt: '19:00', durationMinutes: 240, gameId: null });
  }
  removeWindow(index: number): void { if (this.canWrite) this.draft.windows.splice(index, 1); }
  save(): void { this.submit(this.draft); }
  disable(): void {
    if (!this.canWrite || !this.selected || !this.disableConfirmation) return;
    // Disable the saved document, not an accidental mixture with unsaved edits.
    this.submit({ ...structuredClone(this.selected), enabled: false });
  }
  private submit(source: VipSource): void {
    if (!this.canWrite) return;
    this.error = vipValidation(source);
    if (this.selected && source.key !== this.selected.key) this.error = 'A saved source key cannot be changed.';
    if (this.error) return;
    const request = structuredClone(source);
    request.version = this.selected?.version ?? 0;
    this.draft = request; this.notice = ''; this.disableConfirmation = false; this.busy = true;
    this.requests.add(this.service.save(request).pipe(timeout(20_000)).subscribe({
      next: () => { this.busy = false; this.reviewRequired = true; this.savedKey = request.key; this.reload(); },
      error: error => {
        this.busy = false;
        if (this.access.reject(error)) return;
        this.error = this.errorMessage(error, 'The save could not be confirmed. Review the saved source before trying again.');
        if (!(error instanceof HttpErrorResponse) || [0, 404, 409].includes(error.status) || error.status >= 500) {
          this.reviewRequired = true; this.reviewKey = request.key; this.reload();
        }
      }
    }));
  }
  keepDraft(): void {
    if (!this.access.allowed() || !this.canKeepDraft) return;
    if (this.latest) { this.selected = structuredClone(this.latest); this.draft.version = this.latest.version; }
    else this.draft.version = 0;
    this.reviewRequired = false; this.reviewKey = ''; this.error = '';
    this.notice = 'Draft retained. Review it, then save explicitly.';
  }
  useSaved(): void {
    if (!this.access.allowed() || this.busy || !this.recovered || (this.savedKey && !this.latest)) return;
    const latest = this.latest;
    this.savedKey = this.reviewKey = ''; this.reviewRequired = false;
    if (latest) this.select(latest); else this.startNew();
  }
  get reviewRows() {
    const values = (source: VipSource | null): Record<string, string> => source ? {
      Key: source.key, Name: source.name, Provider: source.kind, 'Provider identity': source.externalId,
      'Time zone': source.timeZone, Enabled: String(source.enabled),
      'Weekly windows': source.windows.map(w => (this.days[w.dayOfWeek] ?? '?') + ' ' + w.startsAt + ' · ' + w.durationMinutes + ' minutes · ' +
        (w.gameId == null ? 'Unknown game' : this.channels.find(c => c.gameId === w.gameId)?.name ?? 'Game ' + w.gameId)).join('; ') || 'No weekly windows'
    } : {};
    const draft = values(this.draft), saved = values(this.latest);
    return Object.entries(draft).map(([field, value]) => ({ field, draft: value, saved: saved[field] ?? 'Not present' }));
  }
  recheck(): void {
    if (this.checking) return;
    this.checking = true;
    this.requests.add(this.access.users.restoreSession().pipe(timeout(15_000)).subscribe({
      next: account => { this.checking = false; if (account?.isAdmin) this.access.denied.set(false); },
      error: () => { this.checking = false; this.error = 'Access could not be checked. Please try again.'; }
    }));
  }
  private errorMessage(error: unknown, fallback: string): string {
    if (!(error instanceof HttpErrorResponse)) return fallback;
    const messages: Record<number, string> = {
      400: 'The source or request token was rejected. Check the fields and refresh your session if needed.',
      401: 'Your session has expired. Sign in again.', 403: 'Administrator access is required.',
      409: 'This source changed or its key is reserved. Review the current registry before saving again.',
      413: 'This source is too large. Reduce its windows or text before saving.',
      429: 'Too many requests. Wait before trying again.',
      503: 'VIP administration is unavailable. Reload the registry before retrying a pending save.',
      504: 'The service timed out. The save may have completed; review the saved source before retrying.'
    };
    return messages[error.status] ?? fallback;
  }
}
