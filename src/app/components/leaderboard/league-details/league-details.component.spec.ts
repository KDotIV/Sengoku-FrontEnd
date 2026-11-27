import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject } from 'rxjs';
import { LeagueByOrgData, LeaguePlayerRankingData, LeagueService, LeagueTournamentData } from '../../../services/league.service';
import { LeagueDetailsComponent } from './league-details.component';

describe('League detail route lifecycle', () => {
  it('cancels old section reads on an in-place route change and waits for the new league identity', async () => {
    const oldSchedule = new Subject<LeagueTournamentData[]>(), nextLeague = new Subject<LeagueByOrgData>();
    const oldRankings = new Subject<LeaguePlayerRankingData[]>();
    const league: LeagueByOrgData = { leagueId: 71, leagueName: 'First league', orgId: 1, gameId: 33945,
      gameName: 'Guilty Gear Strive', startDate: '2026-11-27', endDate: null, lastUpdated: null, isActive: true };
    const service = jasmine.createSpyObj<LeagueService>('LeagueService', ['getLeagueById', 'queryTournamentsByLeague', 'queryPlayerRankings']);
    service.getLeagueById.and.callFake(id => id === 71 ? of(league) : nextLeague);
    service.queryTournamentsByLeague.and.callFake(ids => ids[0] === 71 ? oldSchedule : of([]));
    service.queryPlayerRankings.and.callFake(ids => ids[0] === 71 ? oldRankings : of([]));
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'leaderboards/:leagueId', component: LeagueDetailsComponent }]),
      { provide: LeagueService, useValue: service }] });
    const harness = await RouterTestingHarness.create();
    const first = await harness.navigateByUrl('/leaderboards/71', LeagueDetailsComponent);
    expect(first.schedule.status).toBe('loading'); expect(first.rankings.status).toBe('loading');
    const second = await harness.navigateByUrl('/leaderboards/72', LeagueDetailsComponent);
    expect(second).toBe(first); expect(oldSchedule.observed).toBeFalse(); expect(oldRankings.observed).toBeFalse();
    expect(second.league.status).toBe('loading'); expect(second.schedule.status).toBe('idle');
    expect(service.queryTournamentsByLeague).toHaveBeenCalledTimes(1);
    nextLeague.next({ ...league, leagueId: 72, leagueName: 'Second league' }); harness.detectChanges();
    expect(second.schedule.data).toEqual([]); expect(second.rankings.data).toEqual([]);
    expect(harness.routeNativeElement?.textContent).toContain('Second league');
    expect(harness.routeNativeElement?.textContent).not.toContain('First league');
    await harness.navigateByUrl('/leaderboards/invalid', LeagueDetailsComponent);
    expect(nextLeague.observed).toBeFalse(); expect(second.routeError).toContain('invalid');
    expect(service.getLeagueById).toHaveBeenCalledTimes(2);
  });
});
