import { BracketPlayerCard, BracketSnapshot, BracketWatchResult } from './bracket-snapshot.models';

export const testWatchId = '11111111-2222-3333-4444-555555555555';
export const testEventSlug = 'tournament/autumn-clash/event/street-fighter-6';
export function testPlayer(id = 100, gamerTag = 'Oni_Shogi'): BracketPlayerCard {
  return {
    startggPlayerId: id, gamerTag, profileImageUrl: null,
    asOf: '2026-12-05T17:10:00Z', windowStart: '2026-06-05T17:10:00Z', historyStatus: 'Complete',
    topGames: [{ gameId: 1, name: 'Street Fighter 6', enteredEvents: 14 }],
    bestPlacements: [{ tournamentId: 1, tournamentName: 'Autumn Clash', eventId: 10, eventSlug: testEventSlug,
      eventName: 'Street Fighter 6 Singles', gameId: 1, gameName: 'Street Fighter 6', placement: 1, entrants: 128, startTime: '2026-11-14T15:00:00Z' }]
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
