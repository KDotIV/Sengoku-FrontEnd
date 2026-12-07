import { LeaguePlayerStandingDto, LeagueStandingsDto } from './league.models';
import { readLeagueStandings } from './league-standings';

describe('Published league standings presentation contract', () => {
  function standing(overrides: Partial<LeaguePlayerStandingDto> = {}): LeaguePlayerStandingDto {
    return { playerId: 42, playerName: 'Player', rank: 3, currentScore: 0, previousScore: 10, scoreChange: -10,
      scoringResultCount: 1, countedTournamentIds: [99], lastResultUpdatedAt: null, ...overrides };
  }
  function publication(overrides: Partial<LeagueStandingsDto> = {}): LeagueStandingsDto {
    return { leagueId: 71, revision: 8, calculatedAt: '2026-12-06T15:30:00-05:00', freshness: 'current', isBaseline: false,
      policy: { version: 'best-results-v1', resultsPerPlayerPerGame: 4, ranking: 'competition' },
      games: [{ gameId: 17, players: [standing()] }],
      leagueTotals: [{ scope: 'wholeLeague', playerId: 42, currentScore: 77, previousScore: 75, scoreChange: 2 }], ...overrides };
  }
  it('preserves server order, ranks, negative/zero scores, counts and IDs without summing or sorting', () => {
    const wire = publication({ games: [{ gameId: 17, players: [standing(), standing({ playerId: 7, rank: 1, currentScore: 52,
      previousScore: 50, scoreChange: 2, scoringResultCount: 3, countedTournamentIds: [53, 51, 52] }),
      standing({ playerId: 8, rank: 1, currentScore: 52, previousScore: 52, scoreChange: 0 }),
      standing({ playerId: 6, rank: null, scoringResultCount: 0, countedTournamentIds: [] }),
      standing({ playerId: 4, rank: 4, currentScore: -4, previousScore: null, scoreChange: null })] }] });
    const result = readLeagueStandings(wire, 71);
    expect(result.games[0].players).toEqual(wire.games[0].players.map(player => ({ ...player, lastResultUpdatedAt: null })));
    expect(result.games[0].players.map(player => player.playerId)).toEqual([42, 7, 8, 6, 4]);
    expect(result.games[0].players[1].countedTournamentIds).toEqual([53, 51, 52]);
    expect(result.games[0].players[0].scoreChange).toBe(-10);
    expect(result.leagueTotals[0].scoreChange).toBe(2);
    expect(result.policy.resultsPerPlayerPerGame).toBe(4);
    expect(result.calculatedAt?.toISOString()).toBe('2026-12-06T20:30:00.000Z');
    expect(wire.calculatedAt).toBe('2026-12-06T15:30:00-05:00');
  });
  it('keeps unassigned games separate from known and unknown positive IDs', () => {
    const result = readLeagueStandings(publication({ games: [
      { gameId: null, players: [standing()] }, { gameId: 17, players: [] }, { gameId: 999999, players: [] }
    ] }), 71);
    expect(result.games.map(game => game.gameId)).toEqual([null, 17, 999999]);
    expect(result.games.map(game => game.gameName)).toEqual(['Unassigned game', 'Tekken 7', 'Game 999999']);
  });
  it('parses included-result instants with the shared UTC semantics and keeps nulls unknown', () => {
    const result = readLeagueStandings(publication({ calculatedAt: null, games: [{ gameId: 17, players: [
      standing({ lastResultUpdatedAt: '2026-12-06T20:30:00' }), standing({ playerId: 8, lastResultUpdatedAt: null })
    ] }] }), 71);
    expect(result.calculatedAt).toBeNull();
    expect(result.games[0].players[0].lastResultUpdatedAt?.toISOString()).toBe('2026-12-06T20:30:00.000Z');
    expect(result.games[0].players[1].lastResultUpdatedAt).toBeNull();
  });
  it('retains unpublished, published-empty, pending-last-publication and baseline distinctions', () => {
    const unpublished = readLeagueStandings(publication({ revision: null, calculatedAt: null, freshness: 'pending',
      isBaseline: false, games: [], leagueTotals: [] }), 71);
    const empty = readLeagueStandings(publication({ games: [], leagueTotals: [] }), 71);
    const pendingEmpty = readLeagueStandings(publication({ games: [], leagueTotals: [], freshness: 'pending' }), 71);
    const baseline = readLeagueStandings(publication({ isBaseline: true, games: [{ gameId: 17, players: [
      standing({ previousScore: null, scoreChange: null })] }] }), 71);
    expect(unpublished.revision).toBeNull(); expect(unpublished.freshness).toBe('pending'); expect(unpublished.calculatedAt).toBeNull();
    expect(empty.revision).toBe(8); expect(empty.freshness).toBe('current'); expect(empty.games).toEqual([]);
    expect(pendingEmpty.revision).toBe(8); expect(pendingEmpty.freshness).toBe('pending'); expect(pendingEmpty.games).toEqual([]);
    expect(baseline.isBaseline).toBeTrue(); expect(baseline.games[0].players[0].scoreChange).toBeNull();
  });
  it('accepts signed 32-bit score boundaries and never rounds scores', () => {
    const result = readLeagueStandings(publication({ games: [{ gameId: 17, players: [standing({ currentScore: -2147483648,
      previousScore: 2147483647, scoreChange: -2147483648 })] }] }), 71);
    expect(result.games[0].players[0].currentScore).toBe(-2147483648);
    expect(result.games[0].players[0].previousScore).toBe(2147483647);
  });
  it('rejects contradictory unpublished envelopes rather than hiding their data behind awaiting publication', () => {
    const unpublished = publication({ revision: null, calculatedAt: null, freshness: 'pending', games: [], leagueTotals: [] });
    const invalid = [
      { ...unpublished, freshness: 'current' },
      { ...unpublished, calculatedAt: '2026-12-06T21:00:00Z' },
      { ...unpublished, games: [{ gameId: 17, players: [standing()] }] },
      { ...unpublished, leagueTotals: publication().leagueTotals }
    ];
    for (const value of invalid) expect(() => readLeagueStandings(value, 71)).withContext(JSON.stringify(value)).toThrowError(/invalid/);
    expect(readLeagueStandings(unpublished, 71).revision).toBeNull();
    expect(readLeagueStandings(publication({ calculatedAt: null }), 71).calculatedAt).toBeNull();
  });
  it('leaves publication metadata and deltas identical on an unchanged read', () => {
    const wire = publication();
    expect(readLeagueStandings(wire, 71)).toEqual(readLeagueStandings(wire, 71));
  });
  it('rejects missing or malformed publication fields instead of treating them as an empty publication', () => {
    const invalid: unknown[] = [null, [], {}, publication({ games: null as never }), publication({ leagueTotals: null as never }),
      publication({ policy: null as never }), publication({ isBaseline: undefined as never }), publication({ revision: undefined as never }),
      publication({ freshness: 'ready' as never }), publication({ calculatedAt: 'not a timestamp' }),
      publication({ revision: 1.5 }), publication({ revision: Number.MAX_SAFE_INTEGER + 1 }),
      publication({ policy: { version: 'best-results-v1', resultsPerPlayerPerGame: 0, ranking: 'competition' } }),
      publication({ policy: { version: 'best-results-v1', resultsPerPlayerPerGame: 3, ranking: 'dense' as never } }),
      publication({ games: [{ gameId: 17, players: undefined as never }] }),
      publication({ games: [{ gameId: 0, players: [] }] }),
      publication({ leagueId: 72 })];
    for (const value of invalid) expect(() => readLeagueStandings(value, 71)).withContext(JSON.stringify(value)).toThrowError(/invalid/);
  });
  it('rejects malformed player/totals rows without dropping or defaulting individual rows', () => {
    const invalid: unknown[] = [null, {}, standing({ rank: 0 }), standing({ currentScore: 1.5 }),
      standing({ currentScore: 2147483648 }), standing({ scoreChange: undefined as never }), standing({ previousScore: undefined as never }),
      standing({ countedTournamentIds: null as never }), standing({ countedTournamentIds: [0] }), standing({ scoringResultCount: -1 }),
      standing({ playerName: 42 as never }), standing({ lastResultUpdatedAt: '0001-01-01T00:00:00' })];
    for (const value of invalid) expect(() => readLeagueStandings(publication({ games: [{ gameId: 17, players: [value as never] }] }), 71))
      .withContext(JSON.stringify(value)).toThrowError(/invalid/);
    expect(() => readLeagueStandings(publication({ leagueTotals: [{ scope: 'game' as never, playerId: 42, currentScore: 7,
      previousScore: null, scoreChange: null }] }), 71)).toThrowError(/invalid/);
  });
});
