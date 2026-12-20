import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterModule, RouterOutlet } from '@angular/router';
import { filter, finalize } from 'rxjs';
import { UserService } from './services/user.service';
import { apiErrorMessage } from './shared/api-error';
import { tvAdminEnabled, tvAdministrator } from './shared/tv-admin-enabled';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterModule],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager
})
export class AppComponent implements OnInit {
  readonly users = inject(UserService);
  get showTvAdmin(): boolean {
    return tvAdminEnabled() && this.users.ready() && !this.users.sessionError() && tvAdministrator(this.users.account());
  }
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  playerOnly = location.pathname.startsWith('/watch-guide/popout/');
  signingOut = false;
  accountError = '';

  ngOnInit(): void {
    if (!this.playerOnly) this.initializeSession();
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const compact = this.router.routerState.snapshot.root.firstChild?.data['playerOnly'] === true;
        if (this.playerOnly && !compact) this.initializeSession();
        this.playerOnly = compact;
      });
  }

  private initializeSession(): void {
    this.users.initialize().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  retrySession(): void {
    this.users.restoreSession().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  logout(): void {
    if (this.signingOut) return;
    this.signingOut = true;
    this.accountError = '';
    this.users.logout().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.signingOut = false)).subscribe({
      next: () => void this.router.navigateByUrl('/'),
      error: error => this.accountError = apiErrorMessage(error, 'Sign-out could not be confirmed. Please try again.')
    });
  }
}
