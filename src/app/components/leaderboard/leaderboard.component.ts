import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LeagueByOrgData, LeagueService } from '../../services/league.service';
import { CalendarDatePipe } from '../../shared/date-only';
import { LeagueLoadState } from './league-load-state';

@Component({
  selector: 'app-leaderboard', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CalendarDatePipe],
  templateUrl: './leaderboard.component.html', styleUrl: './leaderboard.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class LeaderboardComponent {
  readonly catalogue = new LeagueLoadState<LeagueByOrgData[]>();
  private readonly leagues = inject(LeagueService);
  private readonly router = inject(Router);
  leagueId = '';
  inputError = '';
  constructor() {
    inject(DestroyRef).onDestroy(() => this.catalogue.reset());
    this.loadLeagues();
  }
  loadLeagues(): void { this.catalogue.load(this.leagues.queryAvailableLeagues(), 'League catalogue'); }
  openRegistration(): void {
    this.inputError = '';
    if (/^[1-9]\d*$/.test(this.leagueId.trim()) && +this.leagueId <= 2147483647) {
      void this.router.navigate(['/leaderboards', +this.leagueId, 'register']);
    } else this.inputError = 'Enter a valid league ID.';
  }
}
