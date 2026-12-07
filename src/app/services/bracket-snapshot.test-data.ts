import { BracketPlayerCard, BracketSnapshot, BracketWatchResult } from './bracket-snapshot.models';

export const testWatchId = '11111111-2222-3333-4444-555555555555';
export const testEventSlug = 'tournament/autumn-clash/event/street-fighter-6';
export function testPlayer(id = 100, gamerTag = 'Oni_Shogi'): BracketPlayerCard {
  return {
    startggPlayerId: id, gamerTag, profileImageUrl: null,
    asOf: '2026-12-05T17:10:00Z', windowStart: '2026-06-05T17:10:00Z', historyStatus: 'Complete',
    topGames: [{ gameId: 43868, name: 'Street Fighter 6', enteredEvents: 14 }],
    bestPlacements: [{ tournamentId: 1, tournamentName: 'Autumn Clash', eventId: 10, eventSlug: testEventSlug,
      eventName: 'Street Fighter 6 Singles', gameId: 43868, gameName: 'Street Fighter 6', placement: 1, entrants: 128, startTime: '2026-11-14T15:00:00Z' }]
  };
}
export function testSnapshot(overrides: Partial<BracketSnapshot> = {}): BracketSnapshot {
  return {
    snapshotId: 'aaaaaaaa-2222-3333-4444-555555555555', watchId: testWatchId,
    eventId: 10, eventSlug: testEventSlug, eventName: 'Street Fighter 6 Singles', startggPlayerId: 100, entrantId: 20,
    phaseId: 30, phaseGroupId: 40, phaseName: 'Pools', poolName: 'A1', bracketType: 'DOUBLE_ELIMINATION',
    startTime: '2026-12-05T18:00:00Z', capturedAt: '2026-12-05T19:34:00Z', state: 'Active',
    path: [{ entrantId: 21, playerLink: 101, gamerTag: 'Rival', pathStep: 1, pathSetId: 'set-1', pathSetIdentifier: 'A1', sourceSetIdentifier: 'Direct' }],
    players: [testPlayer(), testPlayer(101, 'Rival')], ...overrides
  };
}
export function testWatch(overrides: Partial<BracketWatchResult> = {}): BracketWatchResult {
  const snapshot = testSnapshot();
  return { watchId: testWatchId, outcome: 'Cached', lastCheckedAt: snapshot.capturedAt,
    nextCheckAt: null, refreshAllowedAt: null, lastError: null, snapshot, rounds: [snapshot], ...overrides };
}

export function testCompletedSnapshot(): BracketSnapshot {
  const ids = [101, 102, 103, 104, 105, 106, 103, 103];
  const names = ['A very long sponsored opponent name with spaces and Møkū', 'Uncle', 'Hyde', 'Eastside', 'Shiesty', 'Champ'];
  const players = [testPlayer(), ...names.map((name, index) => testPlayer(101 + index, name))];
  players[2].historyStatus = 'Unavailable'; players[2].topGames = []; players[2].bestPlacements = [];
  players[3].bestPlacements = [];
  return testSnapshot({ state: 'Completed', path: [], finalPlacement: 1, entrantCount: 26,
    playedSetsStatus: 'Complete', playedSetsOrder: 'PhaseProgressionFallback', byeCount: 0, players,
    playedSets: ids.map((id, index) => ({
      setId: String(1000 + index), setUrl: `https://www.start.gg/${testEventSlug}/set/${1000 + index}`, sequence: index + 1,
      phaseId: index < 2 ? 30 : 31, phaseGroupId: index < 2 ? 40 : 41,
      phaseName: index < 2 ? 'Pools' : 'Top 8', poolName: 'A1', roundLabel: index === 7 ? 'Grand Final Reset' : 'Round ' + (index + 1), round: index + 1,
      opponentEntrantId: id + 100, opponentStartggPlayerId: id, opponentName: names[id - 101],
      result: index === 2 ? 'Loss' : 'Win', playerScore: index < 4 ? (index === 2 ? 0 : 2) : null,
      opponentScore: index < 4 ? (index === 2 ? 2 : 0) : null, displayScore: null,
      completedAt: index === 7 ? null : '2026-12-05T19:30:00Z', startedAt: null
    })) });
}

export function testCarouselSnapshot(): BracketSnapshot {
  const names = ['Rival', 'Kaze', 'A very long gamerTag with spaces and Møkū', 'Sora', 'Ren', 'Private history', 'Missing dossier'];
  const players = [testPlayer(), ...names.slice(0, -1).map((name, i) => testPlayer(101 + i, name))];
  for (const player of players) {
    player.topGames.push({ gameId: 33945, name: 'Guilty Gear Strive', enteredEvents: 8 }, { gameId: 49783, name: 'Tekken 8', enteredEvents: 4 });
    const best = player.bestPlacements[0];
    player.bestPlacements = Array.from({ length: 5 }, (_, i) => ({ ...best, tournamentId: i + 1, tournamentName: ['Autumn Clash', 'Arcade Summit', 'Weekend Warriors', 'Night Shift Open', 'City Clash'][i], placement: i + 1 }));
  }
  players[4].topGames = []; players[4].bestPlacements = [];
  players[6].historyStatus = 'Unavailable'; players[6].topGames = []; players[6].bestPlacements = [];
  return testSnapshot({ players, path: names.map((name, i) => ({
    entrantId: 21 + i, playerLink: 101 + i, gamerTag: name,
    pathStep: [1, 2, 2, 3, 3, null, null][i], pathSetId: `set-${i}`, pathSetIdentifier: `A${i + 1}`, sourceSetIdentifier: 'Unresolved'
  })) });
}
