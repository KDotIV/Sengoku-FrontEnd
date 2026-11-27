import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, finalize, timeout } from 'rxjs';
import { LeagueByOrgData, LeagueRegistration, LeagueService } from '../../../services/league.service';
import { UserService, StartggProfilePreview } from '../../../services/user.service';
import { StartggLinkComponent } from '../../user/startgg-link/startgg-link.component';
import { apiErrorMessage } from '../../../shared/api-error';

@Component({
  selector: 'app-league-register', standalone: true,
  imports: [FormsModule, RouterLink, StartggLinkComponent],
  templateUrl: './league-register.component.html', styleUrl: './league-register.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class LeagueRegisterComponent {
  readonly users = inject(UserService);
  private readonly leagues = inject(LeagueService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly leagueId = signal(0);
  league?: LeagueByOrgData;
  leagueLoading = false;
  leagueError = '';
  profileSlug = '';
  preview: StartggProfilePreview['data'] = null;
  previewLoading = false;
  previewError = '';
  membership: LeagueRegistration | null = null;
  checking = false;
  saving = false;
  needsReview = false;
  error = '';
  private leagueRequest?: Subscription;
  private previewRequest?: Subscription;
  private membershipRequest?: Subscription;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.leagueRequest?.unsubscribe();
      this.clearPreview();
      const raw = params.get('leagueId') ?? '';
      const id = /^[1-9]\d*$/.test(raw) && +raw <= 2147483647 ? +raw : 0;
      this.league = undefined; this.leagueError = ''; this.leagueId.set(id);
      if (!id) { this.leagueError = 'This league ID is invalid.'; return; }
      this.leagueLoading = true;
      this.leagueRequest = this.leagues.getLeagueById(id).pipe(timeout(20_000),
        takeUntilDestroyed(this.destroyRef), finalize(() => this.leagueLoading = false)
      ).subscribe({
        next: league => { this.league = league; if (!league) this.leagueError = 'This league is unavailable.'; },
        error: error => this.leagueError = apiErrorMessage(error, 'Unable to load this league. Reload the page to try again.')
      });
    });
    effect(() => {
      const account = this.users.account();
      const id = this.leagueId();
      untracked(() => {
        this.membershipRequest?.unsubscribe();
        this.membership = null; this.error = ''; this.needsReview = false;
        if (account && id) this.checkRegistration();
      });
    });
  }

  get returnTo(): string { return `/leaderboards/${this.leagueId()}/register`; }
  get verified(): boolean {
    const account = this.users.account(), link = this.users.startgg()?.link;
    return !!account && !!link && link.userId === account.userId && link.playerId === account.playerId && account.playerId > 0;
  }
  get profileMatches(): boolean {
    return !this.preview || this.preview.startggPlayerId === this.users.startgg()?.link?.startggPlayerId;
  }
  get canRegister(): boolean {
    return !!this.league?.isActive && this.verified && this.profileMatches && !!this.membership &&
      this.matchesCurrentIdentity(this.membership) && !this.membership.registered && !this.saving && !this.checking && !this.needsReview;
  }
  clearPreview(): void {
    this.previewRequest?.unsubscribe(); this.preview = null; this.previewError = '';
  }
  previewProfile(): void {
    this.clearPreview();
    if (!this.profileSlug.trim()) { this.previewError = 'Enter a Start.gg profile URL or user slug.'; return; }
    this.previewLoading = true;
    this.previewRequest = this.users.previewStartggProfile(this.profileSlug).pipe(timeout(20_000),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.previewLoading = false)
    ).subscribe({
      next: result => this.preview = result.data,
      error: error => this.previewError = apiErrorMessage(error, 'Unable to preview this profile. Check the user slug and try again.')
    });
  }
  checkRegistration(): void {
    if (!this.users.account() || !this.leagueId() || this.saving) return;
    this.membershipRequest?.unsubscribe();
    this.checking = true; this.membership = null;
    this.membershipRequest = this.leagues.registration(this.leagueId()).pipe(timeout(20_000),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.checking = false)
    ).subscribe({
      next: result => {
        if (!this.matchesCurrentIdentity(result)) { this.needsReview = true; this.error = 'Your player identity changed. Refresh your account before joining.'; return; }
        this.membership = result; this.needsReview = false;
        this.error = result.registered ? '' : 'Your player has not joined this league yet.';
      },
      error: error => { this.needsReview = true; this.error = apiErrorMessage(error, 'Unable to check league membership. Check again before joining.', 'league-registration'); }
    });
  }
  register(): void {
    if (!this.canRegister) return;
    this.saving = true; this.error = '';
    this.membershipRequest = this.leagues.register(this.leagueId()).pipe(timeout(20_000),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.saving = false)
    ).subscribe({
      next: result => {
        if (!result.registered || !this.matchesCurrentIdentity(result)) {
          this.needsReview = true; this.error = 'Registration could not be confirmed. Check membership before trying again.'; return;
        }
        this.membership = result;
      },
      // A response can be lost after commit. Never replay a write.
      error: error => { this.needsReview = true; this.error = apiErrorMessage(error, 'Registration could not be confirmed. Check membership before trying again.', 'league-registration'); }
    });
  }
  private matchesCurrentIdentity(result: LeagueRegistration): boolean {
    return result.leagueId === this.leagueId() && result.playerId === this.users.account()?.playerId;
  }
}
