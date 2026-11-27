import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription, timeout } from 'rxjs';
import { FeedsService } from '../../../services/feeds.service';
import { EventFeedOptions } from '../../../services/feeds.models';
import { FeedAdminAccess } from './feed-admin-access';
import { AdminFeedEditorComponent } from './admin-feed-editor.component';
import { MajorCalendarAdminComponent } from './major-calendar-admin.component';
import { apiErrorMessage } from '../../../shared/api-error';

@Component({
  selector: 'app-feed-admin', imports: [RouterLink, AdminFeedEditorComponent, MajorCalendarAdminComponent], providers: [FeedAdminAccess],
  template: `<section class="admin"><a routerLink="/feeds">Back to Event Feeds</a><h1>Feed administration</h1>
    @if (!access.users.ready()) { <p role="status">Checking your session…</p> }
    @else if (!access.users.account()) { <p>Sign in with an administrator account to manage feeds.</p><a routerLink="/user-login" [queryParams]="{returnTo: '/feeds/admin'}">Sign in</a> }
    @else if (!access.allowed()) { <p role="alert">Administrator access is required. Management actions are unavailable.</p><button type="button" (click)="recheck()" [disabled]="checking">Check access again</button> }
    @else {
      <nav aria-label="Administration views"><button type="button" [attr.aria-pressed]="tab === 'feeds'" (click)="tab = 'feeds'">Manage shared feeds</button>
        <button type="button" [attr.aria-pressed]="tab === 'calendar'" (click)="tab = 'calendar'">Major-event calendar</button></nav>
      @if (loading) { <p role="status">Loading catalogue options…</p> }
      @if (options; as catalogue) {
        @for (owner of [access.users.account()?.userId]; track owner) {
        @if (tab === 'feeds') { <app-admin-feed-editor [options]="catalogue" /> }
        @else { <app-major-calendar-admin [options]="catalogue" /> }
        }
      } @else if (!loading) { <button type="button" (click)="loadOptions()">Reload options</button> }
    }
    @if (error) { <p role="alert">{{ error }}</p> }
  </section>`,
  styles: `.admin{max-width:1500px;margin:auto;font-size:1rem;line-height:1.5}h1{font-size:clamp(2rem,4vw,3rem)}nav{display:flex;flex-direction:row;min-height:0;flex-wrap:wrap;gap:12px;margin:24px 0}button[aria-pressed=true]{border-color:#8ce4ff;background:#153244}`,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class FeedAdminComponent {
  readonly access = inject(FeedAdminAccess);
  private readonly feeds = inject(FeedsService);
  private requests = new Subscription();
  options: EventFeedOptions | null = null;
  tab: 'feeds' | 'calendar' = 'feeds';
  loading = false;
  checking = false;
  error = '';
  constructor() {
    effect(() => {
      const allowed = this.access.allowed();
      const userId = this.access.users.account()?.userId;
      untracked(() => {
        this.requests.unsubscribe(); this.requests = new Subscription();
        this.options = null; this.loading = this.checking = false; this.error = '';
        if (allowed && userId) this.loadOptions();
      });
    });
    inject(DestroyRef).onDestroy(() => this.requests.unsubscribe());
  }
  loadOptions(): void {
    if (!this.access.allowed() || this.loading) return;
    this.loading = true; this.error = '';
    this.requests.add(this.feeds.getOptions().pipe(timeout(15_000)).subscribe({
      next: options => { this.options = options; this.loading = false; },
      error: error => { this.loading = false; this.access.reject(error); this.error = apiErrorMessage(error, 'Options could not be loaded.', 'feed-admin'); }
    }));
  }
  recheck(): void {
    if (this.checking) return;
    this.checking = true;
    this.requests.add(this.access.users.restoreSession().pipe(timeout(15_000)).subscribe({
      next: account => { this.checking = false; if (account?.isAdmin) this.access.denied.set(false); },
      error: () => { this.checking = false; this.error = 'Access could not be checked. Please try again.'; }
    }));
  }
}
