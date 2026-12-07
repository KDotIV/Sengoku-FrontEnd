import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, Observable, throwError } from 'rxjs';
import { environment } from '../../environments/environment-api';
import { gameName } from '../shared/game-catalogue';
import { dateOnly } from '../shared/date-only';
import { parseUtcDate } from '../shared/utc-date';
import { UserService } from './user.service';
import { LeagueByOrgData, LeagueDto, LeaguePlayerRankingData, LeagueRankingDto, LeagueRegistration, LeagueScheduleDto, LeagueStandingsData, LeagueTournamentData } from './league.models';
import { readLeagueStandings } from './league-standings';
export type { LeagueByOrgData, LeaguePlayerRankingData, LeagueRegistration, LeagueStandingsData, LeagueTournamentData } from './league.models';

function timestamp(value: string | null): Date | null {
  return typeof value === 'string' && !value.startsWith('0001-') ? parseUtcDate(value) : null;
}
function label(id: number): string { return id > 0 ? gameName(id) : 'Game to be announced'; }
function eventUrl(slug: string | null): string | null {
  return typeof slug === 'string' && /^tournament\/[a-z\d_-]+(?:\/(?:event\/[a-z\d_-]+|details))?$/i.test(slug)
    ? `https://www.start.gg/${slug}` : null;
}
function mapLeague(dto: LeagueDto): LeagueByOrgData {
  return { leagueId: dto.leagueId, leagueName: dto.leagueName, orgId: dto.orgId, isActive: dto.isActive,
    gameId: dto.game, gameName: label(dto.game), startDate: dateOnly(dto.startDate), endDate: dateOnly(dto.endDate), lastUpdated: timestamp(dto.lastUpdate) };
}
function rows<T>(value: T[]): T[] {
  if (!Array.isArray(value)) throw new Error('The league response was not a list.');
  return value;
}
@Injectable({ providedIn: 'root' })
export class LeagueService {
  constructor(private http: HttpClient, private users: UserService) {}
  private params(leagueIds: number[]): HttpParams { return new HttpParams({ fromObject: { leagueIds } }); }
  getLeagueById(leagueId: number): Observable<LeagueByOrgData | undefined> {
    return this.http.get<LeagueDto[]>(`${environment.apiUrl}/leagues/GetLeaguesByLeagueIds`, { params: this.params([leagueId]) })
      .pipe(map(result => rows(result).map(mapLeague).find(league => league.leagueId === leagueId)));
  }
  queryAvailableLeagues(): Observable<LeagueByOrgData[]> {
    return this.http.get<LeagueDto[]>(`${environment.apiUrl}/leagues/GetAvailableLeagues`).pipe(map(result => rows(result).map(mapLeague)));
  }
  queryTournamentsByLeague(leagueIds: number[]): Observable<LeagueTournamentData[]> {
    return this.http.get<LeagueScheduleDto[]>(`${environment.apiUrl}/leagues/GetLeagueTournamentSchedule`, { params: this.params(leagueIds) }).pipe(
      map(result => rows(result).map(dto => {
        const startTime = timestamp(dto.startTime);
        return { ...dto, playerIds: dto.playerIds ?? [], viewershipUrls: dto.viewershipUrls ?? [], entrantsNum: dto.entrantsNum ?? null,
          gameName: label(dto.gameId), startTime, lastUpdated: timestamp(dto.lastUpdated), eventUrl: eventUrl(dto.urlSlug),
          isPast: !!startTime && startTime.getTime() < Date.now() };
      }).sort((a, b) => (a.startTime?.getTime() ?? Infinity) - (b.startTime?.getTime() ?? Infinity) || a.tournamentLinkId - b.tournamentLinkId))
    );
  }
  queryPlayerRankings(leagueIds: number[], topN: number): Observable<LeaguePlayerRankingData[]> {
    return this.http.get<LeagueRankingDto[]>(`${environment.apiUrl}/leagues/GetLeaderboardResultsByLeagueId`, {
      params: this.params(leagueIds).set('topN', topN)
    }).pipe(map(result => rows(result).map(dto => ({ ...dto, scoreChange: dto.scoreChange ?? null,
      gameName: label(dto.gameId), lastUpdated: timestamp(dto.lastUpdated) }))));
  }
  getStandings(leagueId: number): Observable<LeagueStandingsData> {
    if (!Number.isSafeInteger(leagueId) || leagueId < 1 || leagueId > 2147483647) {
      return throwError(() => new Error('A positive league ID is required.'));
    }
    return this.http.get<unknown>(`${environment.apiUrl}/leagues/${leagueId}/standings`)
      .pipe(map(response => readLeagueStandings(response, leagueId)));
  }
  registration(leagueId: number): Observable<LeagueRegistration> {
    return this.users.authenticatedGet(`/leagues/${leagueId}/registration`);
  }
  register(leagueId: number): Observable<LeagueRegistration> {
    return this.users.protectedPost(`/leagues/${leagueId}/registration`, {});
  }
}
