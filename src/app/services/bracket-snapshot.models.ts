export interface BracketEventChoice { eventId: number; eventSlug: string; name: string; game: string | null; }
export interface BracketPlayerChoice { startggPlayerId: number; entrantId: number; gamerTag: string; prefix?: string | null; }
export interface BracketLookupResult { events: BracketEventChoice[]; players: BracketPlayerChoice[]; }
export interface BracketSelection { eventSlug: string; startggPlayerId: number; }
export type BracketState = 'AwaitingAssignment' | 'AwaitingSeeding' | 'Scheduled' | 'Active' |
  'AwaitingNextRound' | 'Completed' | 'Eliminated' | 'Disqualified';
export interface BracketPathEntry {
  entrantId: number; playerLink: number; gamerTag: string; pathStep: number | null;
  pathSetId: string; pathSetIdentifier: string; sourceSetIdentifier: string;
}
export interface BracketPlayerCard {
  startggPlayerId: number; gamerTag: string; profileImageUrl: string | null;
  asOf: string; windowStart: string; historyStatus: 'Complete' | 'Unavailable';
  topGames: Array<{ gameId: number; name: string; enteredEvents: number }>;
  bestPlacements: Array<{
    tournamentId: number; tournamentName: string; eventId: number; eventSlug: string; eventName: string;
    gameId: number; gameName: string; placement: number; entrants: number; startTime: string;
  }>;
}
export interface BracketPlayedSet {
  setId: string; setUrl: string; sequence: number;
  phaseId: number; phaseGroupId: number; phaseName: string | null; poolName: string | null;
  roundLabel: string; round: number;
  opponentEntrantId: number; opponentStartggPlayerId: number; opponentName: string;
  result: 'Win' | 'Loss' | 'Unresolved'; playerScore: number | null; opponentScore: number | null;
  displayScore: string | null; completedAt: string | null; startedAt: string | null;
}
export interface BracketSnapshot {
  snapshotId: string; watchId: string; eventId: number; eventSlug: string; eventName: string;
  startggPlayerId: number; entrantId: number; phaseId: number | null; phaseGroupId: number | null;
  phaseName: string | null; poolName: string | null; bracketType: string | null;
  startTime: string | null; capturedAt: string; state: BracketState;
  path: BracketPathEntry[]; players: BracketPlayerCard[];
  finalPlacement?: number | null; entrantCount?: number | null;
  playedSetsStatus?: 'NotCaptured' | 'Complete'; playedSetsOrder?: 'PhaseProgressionCompletion' | 'PhaseProgressionFallback' | null;
  byeCount?: number | null; playedSets?: BracketPlayedSet[] | null;
}
export interface BracketWatchResult {
  watchId: string; outcome: 'Cached' | 'Refreshing' | 'Cooldown';
  lastCheckedAt: string | null; nextCheckAt: string | null; refreshAllowedAt: string | null;
  lastError: string | null; snapshot: BracketSnapshot | null; rounds: BracketSnapshot[];
}
export interface SnapshotReply { result: BracketWatchResult; retryAt: number | null; }
export const validWatchId = (id: string): boolean => /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);
export const terminalSnapshot = (snapshot: BracketSnapshot | null): boolean =>
  !!snapshot && ['Completed', 'Eliminated', 'Disqualified'].includes(snapshot.state);

export const snapshotStates: Record<BracketState, { label: string; description: string }> = {
  AwaitingAssignment: { label: 'Awaiting pool assignment', description: 'No pool has been assigned yet. Checks continue until an assignment is published.' },
  AwaitingSeeding: { label: 'Awaiting seeding', description: 'The pool is assigned, but player sets have not been published yet.' },
  Scheduled: { label: 'Scheduled', description: 'This pool has not started yet. Opponents may change before play begins.' },
  Active: { label: 'Active', description: 'This is the current path captured from Start.gg. Later opponents may change as sets finish.' },
  AwaitingNextRound: { label: 'Awaiting next pool', description: 'This player has finished this pool. Checks continue until their next pool assignment is confirmed.' },
  Completed: { label: 'Completed', description: 'This run is complete. Automatic checks have stopped.' },
  Eliminated: { label: 'Eliminated', description: 'This player has been eliminated. Automatic checks have stopped.' },
  Disqualified: { label: 'Disqualified', description: 'This player was disqualified. Automatic checks have stopped.' }
};
