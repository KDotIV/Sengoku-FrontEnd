/** Provider wire DTOs. Keep API spelling separate from display models. */
export interface LeagueDto {
  leagueId: number; leagueName: string; orgId: number; game: number;
  startDate: string | null; endDate: string | null; lastUpdate: string | null; isActive: boolean;
}
export interface LeagueScheduleDto {
  leagueId: number; tournamentLinkId: number; tournamentName: string; urlSlug: string | null;
  playerIds: number[] | null; entrantsNum: number | null; lastUpdated: string | null;
  viewershipUrls: string[] | null; gameId: number; startTime: string | null;
}
/** One scoring result per player/league/game/tournament, not a player total. */
export interface LeagueRankingDto {
  playerId: number; leagueId: number; leagueName: string; playerName: string;
  gainedPoints: number; tournamentId: number; urlSlug: string | null;
  currentScore: number; scoreChange: number | null; tournamentCount: number;
  gameId: number; lastUpdated: string | null;
}
export interface LeagueByOrgData extends Omit<LeagueDto, 'lastUpdate' | 'game'> {
  /** Validated YYYY-MM-DD calendar dates, not local timestamps. */
  startDate: string | null; endDate: string | null;
  gameId: number; gameName: string; lastUpdated: Date | null;
}
export interface LeagueTournamentData extends Omit<LeagueScheduleDto, 'lastUpdated' | 'startTime' | 'playerIds' | 'viewershipUrls'> {
  gameName: string; lastUpdated: Date | null; startTime: Date | null;
  playerIds: number[]; viewershipUrls: string[]; eventUrl: string | null; isPast: boolean;
}
export interface LeaguePlayerRankingData extends Omit<LeagueRankingDto, 'lastUpdated'> {
  gameName: string; lastUpdated: Date | null;
}
export interface LeagueRegistration {
  leagueId: number; playerId: number; registered: boolean; alreadyRegistered?: boolean;
}
