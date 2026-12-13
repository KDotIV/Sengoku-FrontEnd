import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { LeagueByOrgData, LeagueService, LeagueTournamentData } from '../../../services/league.service';
import { LeagueStandingsData } from '../../../services/league.models';
import { LeagueDetailsComponent } from './league-details.component';

const league: LeagueByOrgData = { leagueId: 71, leagueName: 'First league', orgId: 1, gameId: 33945,
  gameName: 'Guilty Gear Strive', startDate: '2026-11-27', endDate: null, lastUpdated: null, isActive: true };
function publication(overrides: Partial<LeagueStandingsData> = {}): LeagueStandingsData {
  return { leagueId: 71, revision: 6, calculatedAt: new Date('2026-12-06T21:00:00Z'), freshness: 'current', isBaseline: false,
    policy: { version: 'best-results-v1', resultsPerPlayerPerGame: 2, ranking: 'competition' },
    games: [{ gameId: 33945, gameName: 'Guilty Gear Strive', players: [{ playerId: 8, playerName: 'Zed', rank: 4,
      currentScore: -5, previousScore: -9, scoreChange: 4, scoringResultCount: 2, countedTournamentIds: [99, 17], lastResultUpdatedAt: null }] }],
    leagueTotals: [{ scope: 'wholeLeague', playerId: 8, currentScore: 999, previousScore: 111, scoreChange: 888 }], ...overrides };
}
function configure(data = publication()): jasmine.SpyObj<LeagueService> {
  const service = jasmine.createSpyObj<LeagueService>('LeagueService', ['getLeagueById', 'queryTournamentsByLeague', 'getStandings']);
  service.getLeagueById.and.returnValue(of(league)); service.queryTournamentsByLeague.and.returnValue(of([]));
  service.getStandings.and.returnValue(of(data));
  TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'leaderboards/:leagueId', component: LeagueDetailsComponent }]),
    { provide: LeagueService, useValue: service }] }); return service;
}
async function open(): Promise<RouterTestingHarness> {
  const harness = await RouterTestingHarness.create(); await harness.navigateByUrl('/leaderboards/71', LeagueDetailsComponent);
  harness.detectChanges(); return harness;
}
function text(harness: RouterTestingHarness): string { return harness.routeNativeElement?.textContent ?? ''; }

function tournament(id: number, startTime: Date | null): LeagueTournamentData {
  return { leagueId: 71, tournamentLinkId: id, tournamentName: `Tournament ${id}`, gameId: 33945, gameName: 'Guilty Gear Strive',
    urlSlug: null, eventUrl: null, entrantsNum: 0, playerIds: [], viewershipUrls: [], startTime,
    lastUpdated: new Date('2026-12-06T20:00:00Z'), isPast: id === 3 };
}

describe('League schedule with announced dates', () => {
  it('keeps dated past and future brackets in source order while hiding missing or invalid dates', async () => {
    const service = configure(), future = tournament(1, new Date('2027-01-12T20:00:00Z'));
    const past = tournament(3, new Date('2026-11-01T20:00:00Z'));
    const source = [future, tournament(2, null), past, tournament(4, undefined as never), tournament(5, new Date(NaN))];
    service.queryTournamentsByLeague.and.returnValue(of(source));
    const harness = await open();
    const rows = [...harness.routeNativeElement!.querySelectorAll('.schedule-container tbody tr')];
    expect(rows.map(row => row.querySelector('th')!.textContent?.trim())).toEqual(['Tournament 1', 'Tournament 3']);
    expect(rows[0].querySelector('time')!.getAttribute('datetime')).toBe('2027-01-12T20:00:00.000Z');
    expect(rows[1].querySelector('time')!.getAttribute('datetime')).toBe('2026-11-01T20:00:00.000Z');
    expect(rows[1].classList.contains('past-event')).toBeTrue();
    expect(source.length).toBe(5); expect(source[1].startTime).toBeNull();
    expect(harness.routeNativeElement!.querySelector('.schedule-container')!.textContent).not.toContain('To be announced');
  });
  it('shows an explicit dated-schedule empty state without using result-update or league-season dates', async () => {
    const service = configure();
    // Null also covers absent, invalid and year-0001 wire dates normalized by LeagueService.
    service.queryTournamentsByLeague.and.returnValue(of([tournament(1, null), tournament(2, new Date(NaN))]));
    const harness = await open(), section = harness.routeNativeElement!.querySelector('.schedule-container')!;
    expect(section.textContent).toContain('No tournaments with announced dates are available for this league yet.');
    expect(section.querySelector('table')).toBeNull(); expect(section.textContent).not.toContain('Tournament 1');
    expect(text(harness)).toContain('First league'); expect(text(harness)).toContain('Zed');
  });
  it('reapplies the date filter on each refresh without refreshing standings', async () => {
    const service = configure(); service.queryTournamentsByLeague.and.returnValue(of([tournament(1, new Date('2027-01-12T20:00:00Z'))]));
    const harness = await open(), section = harness.routeNativeElement!.querySelector('.schedule-container')!;
    const refresh = [...section.querySelectorAll('button')].find(button => button.textContent === 'Refresh schedule')!;
    expect(section.textContent).toContain('Tournament 1');
    service.queryTournamentsByLeague.and.returnValue(of([tournament(2, null)])); refresh.click(); harness.detectChanges();
    expect(section.textContent).toContain('No tournaments with announced dates are available for this league yet.');
    expect(section.textContent).not.toContain('Tournament 1'); expect(section.textContent).not.toContain('Tournament 2');
    service.queryTournamentsByLeague.and.returnValue(of([tournament(2, null), tournament(3, new Date('2026-11-01T20:00:00Z'))]));
    expect(refresh.disabled).toBeTrue();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(refresh.disabled).toBeFalse();
    refresh.click(); harness.detectChanges();
    expect(section.textContent).toContain('Tournament 3'); expect(section.textContent).not.toContain('Tournament 2');
    expect(service.queryTournamentsByLeague).toHaveBeenCalledTimes(3); expect(service.getStandings).toHaveBeenCalledTimes(1);
  });
});

describe('Published league standings presentation', () => {
  it('preserves authoritative fields and order rather than using whole-league totals', async () => {
    const data = publication(); data.games[0].players.push({ ...data.games[0].players[0], playerId: 9, playerName: 'Alpha', rank: 5,
      currentScore: -10, previousScore: -10, scoreChange: 0, scoringResultCount: 1, countedTournamentIds: [3] });
    configure(data); const harness = await open(), table = harness.routeNativeElement!.querySelector('.standings-table')!;
    const rows = table.querySelectorAll('tbody tr');
    expect([...rows].map(row => row.querySelector('th')!.textContent)).toEqual(['Zed', 'Alpha']);
    expect(rows[0].children[0].textContent).toBe('4'); expect(rows[0].children[2].textContent).toContain('-5');
    expect(rows[0].children[3].textContent).toContain('2 results'); expect(rows[0].children[3].textContent).toContain('99, 17');
    expect(rows[0].children[4].textContent).toBe('+4'); expect(rows[1].children[4].textContent).toBe('0');
    expect(rows[0].children[5].textContent).toContain('Unavailable');
    expect(text(harness)).toContain('Best 2 results'); expect(text(harness)).toContain('best-results-v1');
    expect(table.textContent).not.toContain('888'); expect(table.textContent).not.toContain('999');
    expect(table.textContent).not.toContain('League change');
  });
  it('keeps ties, a ranked zero and a cleared unranked scope distinct', async () => {
    const data = publication(), original = data.games[0].players[0];
    data.games[0].players = [
      { ...original, playerId: 1, playerName: 'Tie one', rank: 1, currentScore: 5 },
      { ...original, playerId: 2, playerName: 'Tie two', rank: 1, currentScore: 5 },
      { ...original, playerId: 3, playerName: 'Ranked zero', rank: 3, currentScore: 0, scoringResultCount: 1, countedTournamentIds: [5] },
      { ...original, playerId: 4, playerName: 'Removed results', rank: null, currentScore: 0, previousScore: 40,
        scoreChange: -40, scoringResultCount: 0, countedTournamentIds: [] }
    ];
    configure(data); const harness = await open(), rows = harness.routeNativeElement!.querySelectorAll('.standings-table tbody tr');
    expect([...rows].map(row => row.children[0].textContent?.trim())).toEqual(['1', '1', '3', 'UnrankedCleared']);
    expect(rows[2].children[2].textContent).toContain('0'); expect(rows[3].children[4].textContent).toBe('-40');
  });
  it('keeps null game groups separate and tables keyboard accessible', async () => {
    const data = publication(); data.games.push({ gameId: null, gameName: 'Unassigned game', players: data.games[0].players },
      { gameId: 999999, gameName: 'Game 999999', players: data.games[0].players });
    configure(data); const harness = await open();
    expect([...harness.routeNativeElement!.querySelectorAll('.player-rankings-container h3')].map(e => e.textContent))
      .toEqual(['Guilty Gear Strive', 'Unassigned game', 'Game 999999']);
    expect(harness.routeNativeElement!.querySelectorAll('.player-rankings-container .table-wrapper[tabindex="0"][role="region"]').length).toBe(3);
  });
  it('distinguishes awaiting publication from a published empty league', async () => {
    const service = configure(publication({ revision: null, calculatedAt: null, freshness: 'pending', isBaseline: false, games: [], leagueTotals: [] }));
    const harness = await open(); expect(text(harness)).toContain('Awaiting publication');
    expect(text(harness)).not.toContain('No standings in this publication'); expect(text(harness)).not.toContain('Publication revision');
    service.getStandings.and.returnValue(of(publication({ isBaseline: true, games: [], leagueTotals: [] })));
    [...harness.routeNativeElement!.querySelectorAll('button')].find(e => e.textContent === 'Refresh standings')!.click(); harness.detectChanges();
    expect(text(harness)).toContain('No standings in this publication'); expect(text(harness)).toContain('Publication revision 6');
    expect(text(harness)).toContain('Baseline publication'); expect(text(harness)).not.toContain('Awaiting publication');
  });
  it('retains pending populated data with unavailable baseline deltas', async () => {
    const data = publication({ freshness: 'pending', isBaseline: true });
    data.games[0].players[0].previousScore = null; data.games[0].players[0].scoreChange = null;
    configure(data); const harness = await open(); expect(text(harness)).toContain('Update pending');
    expect(text(harness)).toContain('last complete publication'); expect(text(harness)).toContain('Zed');
    expect(harness.routeNativeElement!.querySelector('.standings-table tbody tr')!.children[4].textContent).toBe('Unavailable');
  });
  it('retains pending empty data and does not invent null publication dates', async () => {
    configure(publication({ freshness: 'pending', calculatedAt: null, games: [], leagueTotals: [] })); const harness = await open();
    expect(text(harness)).toContain('Update pending'); expect(text(harness)).toContain('No standings in this publication');
    expect(text(harness)).toContain('Publication time unavailable'); expect(text(harness)).not.toContain('1970');
  });
  it('does not change publication metadata on a no-op GET refresh', async () => {
    const service = configure(), harness = await open(), before = harness.routeNativeElement!.querySelector('.publication-status')!.textContent;
    [...harness.routeNativeElement!.querySelectorAll('button')].find(e => e.textContent === 'Refresh standings')!.click(); harness.detectChanges();
    expect(service.getStandings.calls.allArgs()).toEqual([[71], [71]]);
    expect(harness.routeNativeElement!.querySelector('.publication-status')!.textContent).toBe(before);
  });
  it('retries standings independently from failed schedule reads', async () => {
    const service = configure(); service.queryTournamentsByLeague.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    service.getStandings.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));
    const harness = await open(); expect(text(harness)).toContain('Wait a moment'); expect(text(harness)).not.toContain('No standings in this publication');
    service.getStandings.and.returnValue(of(publication()));
    [...harness.routeNativeElement!.querySelectorAll('button')].find(e => e.textContent === 'Retry standings')!.click(); harness.detectChanges();
    expect(text(harness)).toContain('Zed'); expect(text(harness)).toContain('Schedule could not be loaded');
    expect(service.queryTournamentsByLeague).toHaveBeenCalledTimes(1); expect(service.getStandings).toHaveBeenCalledTimes(2);
  });
  for (const status of [404, 503]) {
    it(`keeps ${status} standings errors distinct from successful empty data`, async () => {
      const service = configure(); service.getStandings.and.returnValue(throwError(() => new HttpErrorResponse({ status })));
      const harness = await open(); expect(text(harness)).toContain(status === 404 ? 'this league could not be found' : 'temporarily unavailable');
      expect(text(harness)).toContain('Retry standings'); expect(text(harness)).not.toContain('No standings in this publication');
    });
  }
});

describe('League detail route lifecycle', () => {
  it('cancels old section reads on an in-place route change and waits for the new league identity', async () => {
    const oldSchedule = new Subject<LeagueTournamentData[]>(), nextLeague = new Subject<LeagueByOrgData>();
    const oldStandings = new Subject<LeagueStandingsData>(); const service = configure();
    service.getLeagueById.and.callFake(id => id === 71 ? of(league) : nextLeague);
    service.queryTournamentsByLeague.and.callFake(ids => ids[0] === 71 ? oldSchedule : of([]));
    service.getStandings.and.callFake(id => id === 71 ? oldStandings : of(publication({ leagueId: 72, games: [], leagueTotals: [] })));
    const harness = await RouterTestingHarness.create();
    const first = await harness.navigateByUrl('/leaderboards/71', LeagueDetailsComponent);
    expect(first.schedule.status).toBe('loading'); expect(first.standings.status).toBe('loading');
    const second = await harness.navigateByUrl('/leaderboards/72', LeagueDetailsComponent);
    expect(second).toBe(first); expect(oldSchedule.observed).toBeFalse(); expect(oldStandings.observed).toBeFalse();
    expect(second.league.status).toBe('loading'); expect(second.schedule.status).toBe('idle');
    expect(service.queryTournamentsByLeague).toHaveBeenCalledTimes(1);
    nextLeague.next({ ...league, leagueId: 72, leagueName: 'Second league' }); harness.detectChanges();
    oldStandings.next(publication());
    expect(second.schedule.data).toEqual([]); expect(second.standings.data!.leagueId).toBe(72);
    expect(harness.routeNativeElement?.textContent).toContain('Second league');
    expect(harness.routeNativeElement?.textContent).not.toContain('First league');
    await harness.navigateByUrl('/leaderboards/invalid', LeagueDetailsComponent);
    expect(nextLeague.observed).toBeFalse(); expect(second.routeError).toContain('invalid');
    expect(service.getLeagueById).toHaveBeenCalledTimes(2);
  });
  it('cancels section reads when destroyed', async () => {
    const service = configure(), schedule = new Subject<LeagueTournamentData[]>(), standings = new Subject<LeagueStandingsData>();
    service.queryTournamentsByLeague.and.returnValue(schedule); service.getStandings.and.returnValue(standings);
    const harness = await open(); expect(schedule.observed).toBeTrue(); expect(standings.observed).toBeTrue();
    harness.fixture.destroy(); expect(schedule.observed).toBeFalse(); expect(standings.observed).toBeFalse();
  });
});
