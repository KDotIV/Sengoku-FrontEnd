import { LeaguePlayerRankingData } from '../../services/league.models';
import { leagueRankings } from './league-rankings';

describe('League ranking results', () => {
  const row = (overrides: Partial<LeaguePlayerRankingData> = {}): LeaguePlayerRankingData => ({
    playerId: 1, playerName: 'Ace', leagueId: 71, leagueName: 'League', gameId: 33945, gameName: 'Guilty Gear Strive',
    gainedPoints: 90, tournamentId: 1, urlSlug: null, currentScore: 0, scoreChange: 12, tournamentCount: 1,
    lastUpdated: null, ...overrides
  });
  it('sums unique results per player, league and game without treating DTO counters as totals', () => {
    const groups = leagueRankings([row(), row(), row({ tournamentId: 2, gainedPoints: 70 }),
      row({ gameId: 43868, gameName: 'Street Fighter 6', gainedPoints: 700 }), row({ leagueId: 72, gainedPoints: 20 })]);
    expect(groups.map(group => [group.leagueId, group.gameId, group.players[0].points, group.players[0].resultCount])).toEqual([
      [71, 33945, 160, 2], [71, 43868, 700, 1], [72, 33945, 20, 1]
    ]);
    expect(groups[0].players[0].leagueChange).toBe(12);
  });
  it('uses competition ranks, includes zero scores and preserves unknown changes/updates', () => {
    const players = leagueRankings([row({ playerId: 2, playerName: 'Bee' }), row(),
      row({ playerId: 3, gainedPoints: 0, scoreChange: 0 }), row({ playerId: 4, gainedPoints: -5, scoreChange: null })])[0].players;
    expect(players.map(player => player.rank)).toEqual([1, 1, 3, 4]);
    expect(players.map(player => player.playerId)).toEqual([1, 2, 3, 4]);
    expect(players[2].leagueChange).toBe(0); expect(players[3].leagueChange).toBeNull();
    expect(players[0].lastUpdated).toBeNull();
    expect(leagueRankings([])).toEqual([]);
  });
  it('deduplicates tournament joins and takes the most recent reported league change', () => {
    const player = leagueRankings([row(), row({ gainedPoints: 50 }),
      row({ tournamentId: 2, gainedPoints: 10, scoreChange: -2, lastUpdated: new Date('2026-11-27T00:00:00Z') })])[0].players[0];
    expect(player.points).toBe(100); expect(player.resultCount).toBe(2); expect(player.leagueChange).toBe(-2);
  });
});
