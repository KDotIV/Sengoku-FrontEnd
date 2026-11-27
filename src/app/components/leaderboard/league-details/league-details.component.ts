import { Component, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { tap } from 'rxjs';
import { LeagueByOrgData, LeaguePlayerRankingData, LeagueService, LeagueTournamentData } from '../../../services/league.service';
import { CalendarDatePipe } from '../../../shared/date-only';
import { LeagueLoadState } from '../league-load-state';
import { leagueRankings } from '../league-rankings';

@Component({
  selector: 'app-league-details', standalone: true,
  imports: [CommonModule, RouterLink, CalendarDatePipe],
  templateUrl: './league-details.component.html', styleUrl: './league-details.component.css',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class LeagueDetailsComponent {
  readonly league = new LeagueLoadState<LeagueByOrgData | undefined>();
  readonly schedule = new LeagueLoadState<LeagueTournamentData[]>();
  readonly rankings = new LeagueLoadState<LeaguePlayerRankingData[]>();
  readonly topN = 3;
  private readonly leagues = inject(LeagueService);
  leagueId = 0;
  routeError = '';
  get rankingGroups() { return leagueRankings(this.rankings.data ?? []); }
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
  private reset(): void { this.league.reset(); this.schedule.reset(); this.rankings.reset(); }
  loadLeague(): void {
    if (!this.leagueId) return;
    this.schedule.reset(); this.rankings.reset();
    this.league.load(this.leagues.getLeagueById(this.leagueId).pipe(tap(league => {
      if (league) { this.loadSchedule(); this.loadRankings(); }
    })), 'League details');
  }
  loadSchedule(): void { this.schedule.load(this.leagues.queryTournamentsByLeague([this.leagueId]), 'Schedule'); }
  loadRankings(): void { this.rankings.load(this.leagues.queryPlayerRankings([this.leagueId], this.topN), 'Standings'); }
}
