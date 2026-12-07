import { gameName } from '../shared/game-catalogue';
import { parseUtcDate } from '../shared/utc-date';
import { LeagueCompatibilityTotalDto, LeaguePlayerStandingData, LeagueStandingsData } from './league.models';

const minimumScore = -2147483648;
const maximumInteger = 2147483647;

function invalid(): never { throw new Error('The published standings response was invalid.'); }
function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : invalid();
}
function list(value: unknown): unknown[] { return Array.isArray(value) ? value : invalid(); }
function text(value: unknown): string { return typeof value === 'string' ? value : invalid(); }
function integer(value: unknown, minimum = minimumScore, maximum = maximumInteger): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum ? value : invalid();
}
function nullableInteger(value: unknown, minimum = minimumScore, maximum = maximumInteger): number | null {
  return value === null ? null : integer(value, minimum, maximum);
}
function instant(value: unknown): Date | null {
  if (value === null) return null;
  if (typeof value !== 'string' || value.startsWith('0001-')) return invalid();
  return parseUtcDate(value) ?? invalid();
}
function player(value: unknown): LeaguePlayerStandingData {
  const row = object(value);
  return {
    playerId: integer(row['playerId'], 1), playerName: text(row['playerName']), rank: nullableInteger(row['rank'], 1),
    currentScore: integer(row['currentScore']), previousScore: nullableInteger(row['previousScore']), scoreChange: nullableInteger(row['scoreChange']),
    scoringResultCount: integer(row['scoringResultCount'], 0), countedTournamentIds: list(row['countedTournamentIds']).map(id => integer(id, 1)),
    lastResultUpdatedAt: instant(row['lastResultUpdatedAt'])
  };
}
function total(value: unknown): LeagueCompatibilityTotalDto {
  const row = object(value);
  if (row['scope'] !== 'wholeLeague') return invalid();
  return { scope: 'wholeLeague', playerId: integer(row['playerId'], 1), currentScore: integer(row['currentScore']),
    previousScore: nullableInteger(row['previousScore']), scoreChange: nullableInteger(row['scoreChange']) };
}

/** Validate the public wire contract and add presentation fields without deriving standings. */
export function readLeagueStandings(value: unknown, requestedLeagueId: number): LeagueStandingsData {
  const response = object(value);
  const leagueId = integer(response['leagueId'], 1);
  if (leagueId !== requestedLeagueId) return invalid();
  const policy = object(response['policy']);
  const version = text(policy['version']);
  if (!version.trim() || policy['ranking'] !== 'competition') return invalid();
  const freshness = response['freshness'];
  if (freshness !== 'pending' && freshness !== 'current') return invalid();
  const isBaseline = response['isBaseline'];
  if (typeof isBaseline !== 'boolean') return invalid();
  const publication: LeagueStandingsData = {
    leagueId, revision: nullableInteger(response['revision'], 1, Number.MAX_SAFE_INTEGER), calculatedAt: instant(response['calculatedAt']),
    freshness, isBaseline,
    policy: { version, resultsPerPlayerPerGame: integer(policy['resultsPerPlayerPerGame'], 1), ranking: 'competition' },
    games: list(response['games']).map(value => {
      const group = object(value);
      const gameId = nullableInteger(group['gameId'], 1);
      return { gameId, gameName: gameId === null ? 'Unassigned game' : gameName(gameId), players: list(group['players']).map(player) };
    }),
    leagueTotals: list(response['leagueTotals']).map(total)
  };
  if (publication.revision === null && (publication.freshness !== 'pending' || publication.calculatedAt !== null
    || publication.games.length > 0 || publication.leagueTotals.length > 0)) return invalid();
  return publication;
}
