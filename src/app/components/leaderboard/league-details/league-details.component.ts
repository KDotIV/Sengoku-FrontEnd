import { Component, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, tap } from 'rxjs';
import { LeagueByOrgData, LeagueService, LeagueTournamentData } from '../../../services/league.service';
import { LeagueStandingsData } from '../../../services/league.models';
import { CalendarDatePipe } from '../../../shared/date-only';
import { LeagueLoadState } from '../league-load-state';

@Component({
  selector: 'app-league-details', standalone: true,
  imports: [CommonModule, RouterLink, CalendarDatePipe],
  templateUrl: './league-details.component.html', styleUrl: './league-details.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class LeagueDetailsComponent {
  readonly league = new LeagueLoadState<LeagueByOrgData | undefined>();
  readonly schedule = new LeagueLoadState<LeagueTournamentData[]>();
  readonly standings = new LeagueLoadState<LeagueStandingsData>();
  private readonly leagues = inject(LeagueService);
  leagueId = 0;
  routeError = '';
  constructor() {
    inject(DestroyRef).onDestroy(() => this.reset());
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.reset(); this.routeError = '';
      const raw = params.get('leagueId') ?? '';
      this.leagueId = /^[1-9]\d*$/.test(raw) && +raw <= 2147483647 ? +raw : 0;
      if (!this.leagueId) { this.routeError = 'This league ID is invalid.'; return; }
      this.loadLeague();
    });
  }
  private reset(): void { this.league.reset(); this.schedule.reset(); this.standings.reset(); }
  loadLeague(): void {
    if (!this.leagueId) return;
    this.schedule.reset(); this.standings.reset();
    this.league.load(this.leagues.getLeagueById(this.leagueId).pipe(tap(league => {
      if (league) { this.loadSchedule(); this.loadStandings(); }
    })), 'League details');
  }
  loadSchedule(): void {
    this.schedule.load(this.leagues.queryTournamentsByLeague([this.leagueId]).pipe(
      map(events => events.filter(event => event.startTime instanceof Date && Number.isFinite(event.startTime.getTime())))
    ), 'Schedule');
  }
  loadStandings(): void { this.standings.load(this.leagues.getStandings(this.leagueId), 'Standings'); }
}
