import { LeaguePlayerRankingData } from '../../services/league.models';

export interface RankedPlayer {
  playerId: number; playerName: string; points: number; resultCount: number;
  leagueChange: number | null; lastUpdated: Date | null; rank: number;
}
export interface RankingGroup { key: string; leagueId: number; gameId: number; gameName: string; players: RankedPlayer[]; }

export function leagueRankings(rows: LeaguePlayerRankingData[]): RankingGroup[] {
  const groups = new Map<string, RankingGroup>();
  const results = new Map<string, Map<number, LeaguePlayerRankingData>>();
  for (const row of rows) {
    const groupKey = `${row.leagueId}:${row.gameId}`, playerKey = `${groupKey}:${row.playerId}`;
    if (!groups.has(groupKey)) groups.set(groupKey, { key: groupKey, leagueId: row.leagueId, gameId: row.gameId, gameName: row.gameName, players: [] });
    const tournaments = results.get(playerKey) ?? new Map<number, LeaguePlayerRankingData>();
    const previous = tournaments.get(row.tournamentId);
    // A repeated join/result must not inflate the player's score or participation.
    if (!previous || row.gainedPoints > previous.gainedPoints ||
      (row.gainedPoints === previous.gainedPoints && (row.lastUpdated?.getTime() ?? 0) > (previous.lastUpdated?.getTime() ?? 0))) tournaments.set(row.tournamentId, row);
    results.set(playerKey, tournaments);
  }
  for (const tournaments of results.values()) {
    const entries = [...tournaments.values()];
    const latest = [...entries].sort((a, b) => (b.lastUpdated?.getTime() ?? 0) - (a.lastUpdated?.getTime() ?? 0) || a.tournamentId - b.tournamentId)[0];
    groups.get(`${latest.leagueId}:${latest.gameId}`)!.players.push({
      playerId: latest.playerId, playerName: latest.playerName, points: entries.reduce((sum, row) => sum + row.gainedPoints, 0),
      resultCount: tournaments.size, leagueChange: latest.scoreChange, lastUpdated: latest.lastUpdated, rank: 0
    });
  }
  for (const group of groups.values()) {
    group.players.sort((a, b) => b.points - a.points || a.playerName.localeCompare(b.playerName) || a.playerId - b.playerId);
    group.players.forEach((player, index) => player.rank = index > 0 && player.points === group.players[index - 1].points ? group.players[index - 1].rank : index + 1);
  }
  return [...groups.values()].sort((a, b) => a.leagueId - b.leagueId || a.gameName.localeCompare(b.gameName));
}
