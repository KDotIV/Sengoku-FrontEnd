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
/** Published aggregate values. The server alone owns scoring, ordering and ranks. */
export interface LeagueScoringPolicyDto {
  version: string; resultsPerPlayerPerGame: number; ranking: 'competition';
}
export interface LeaguePlayerStandingDto {
  playerId: number; playerName: string; rank: number | null;
  currentScore: number; previousScore: number | null; scoreChange: number | null;
  scoringResultCount: number; countedTournamentIds: number[]; lastResultUpdatedAt: string | null;
}
export interface LeagueGameStandingsDto {
  gameId: number | null; players: LeaguePlayerStandingDto[];
}
/** Compatibility total across games; never a game's score change or rank. */
export interface LeagueCompatibilityTotalDto {
  scope: 'wholeLeague'; playerId: number; currentScore: number;
  previousScore: number | null; scoreChange: number | null;
}
export interface LeagueStandingsDto {
  leagueId: number; revision: number | null; calculatedAt: string | null;
  freshness: 'pending' | 'current'; isBaseline: boolean; policy: LeagueScoringPolicyDto;
  games: LeagueGameStandingsDto[]; leagueTotals: LeagueCompatibilityTotalDto[];
}
export interface LeaguePlayerStandingData extends Omit<LeaguePlayerStandingDto, 'lastResultUpdatedAt'> {
  lastResultUpdatedAt: Date | null;
}
export interface LeagueGameStandingsData extends Omit<LeagueGameStandingsDto, 'players'> {
  gameName: string; players: LeaguePlayerStandingData[];
}
export interface LeagueStandingsData extends Omit<LeagueStandingsDto, 'calculatedAt' | 'games'> {
  calculatedAt: Date | null; games: LeagueGameStandingsData[];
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
