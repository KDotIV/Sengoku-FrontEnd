import type { WeekProgram } from './watch-week-contract';

/** Public Junes channel identities. These are independent of preview channel numbers. */
export interface GuideChannel { gameId: number; name: string; }
export type GuideProvider = 'twitch' | 'youtube';

export interface LiveStream {
  provider: GuideProvider;
  key: string;
  sessionId: string;
  broadcasterId: string | null;
  title: string | null;
  evidence: string;
  verifiedAt: string;
  expiresAt: string;
}

export interface ReplayVideo {
  gameId: number;
  tournamentId: number;
  provider: GuideProvider;
  videoId: string;
  broadcasterId: string;
  durationSeconds: number;
  verifiedAt: string;
  validUntil: string;
  available: boolean;
  title: string;
}

export interface ReservedSlot { startsAt: string; endsAt: string; }
export interface ReplaySlot extends ReservedSlot {
  video: ReplayVideo;
  /** Original media clock when only part of the recording is scheduled. */
  sourceStartsAt?: string | null;
}
export type LiveWindow = WeekProgram & { kind: 'plannedLive' };

/** One public change to a reservation. Several airings can share an operator version. */
export interface GuideCorrection extends ReservedSlot {
  gameId: number;
  airingId: string;
  programId: string;
  originalStartsAt: string;
  originalEndsAt: string;
  version: number;
}

/** A selection for this one reserved airing. Revision is independent of the plan version. */
export interface MissedStart {
  airingId: string;
  since: string;
  revision: 1 | 2 | 3;
  selection: 'backup-replay' | 'backup-live' | 'original' | 'standby';
}

/** Server-selected programming. A version can remain unchanged when eligibility changes. */
export interface ChannelGuide {
  gameId: number;
  version: number;
  publishedAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  reservations: ReservedSlot[];
  liveWindow?: LiveWindow | null;
  missedStart?: MissedStart;
  corrections?: GuideCorrection[];
  operatorHalted?: boolean;
  slots: ReplaySlot[];
  serverTime: string;
  kind: 'live' | 'reserved' | 'replay' | 'empty';
  live: LiveStream[];
  replay: ReplaySlot | null;
  offsetSeconds: number | null;
  nextTransitionAt: string | null;
}

/** Validate identities again at the player boundary before constructing provider URLs. */
export function isPlaybackId(provider: GuideProvider, id: string, mode: 'live' | 'replay'): boolean {
  if (typeof id !== 'string') return false;
  if (provider === 'youtube') return /^[A-Za-z0-9_-]{11}$/.test(id);
  if (provider !== 'twitch') return false;
  return mode === 'live' ? /^[a-z0-9_]{1,25}$/.test(id) : /^[1-9]\d{0,18}$/.test(id);
}
