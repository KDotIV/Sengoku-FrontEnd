import { parseUtcDate } from '../shared/utc-date';

/** Provider's operator contract. Keep UTC wire values intact, including fractional seconds. */
export interface OperatorWindow {
  airingId: string;
  programId: string;
  title: string;
  startsAt: string;
  endsAt: string;
}

export interface OperatorGame {
  gameId: number;
  guideVersion: number;
  scheduleRevision: number;
  state: string;
  canMarkDelayed: boolean;
  windows: OperatorWindow[];
  current?: OperatorWindow | null;
  next?: OperatorWindow | null;
  scheduleObservedAt?: string | null;
  scheduleUpdatedAt?: string | null;
}

export interface OperatorStatus {
  version: number;
  halted: boolean;
  refreshVersion: number;
  completedRefresh: number;
  draining: boolean;
  serverTime: string;
  games: OperatorGame[];
  apiReady: boolean;
  workerFresh: boolean;
  synchronized: boolean;
  appliedVersion?: number | null;
  heartbeatAt?: string | null;
}

interface OperatorTarget {
  gameId: number;
  airingId: string;
  programId: string;
  expectedScheduleRevision: number;
  originalStartsAt: string;
  originalEndsAt: string;
}

interface Confirmation {
  requestId: string;
  reason: string;
  confirm: boolean;
}

export interface OperatorCommand extends OperatorTarget, Confirmation {
  expectedVersion: number;
  action: 'markDelayed' | 'editSlot';
  startsAt?: string;
  endsAt?: string;
}

export interface OperatorReceipt {
  requestId: string;
  version: number;
  action: OperatorCommand['action'] | 'adjustSchedule' | 'refresh' | 'halt' | 'resume';
  halted: boolean;
  refreshVersion: number;
  serverTime: string;
}

export interface ScheduleChange extends OperatorTarget {
  startsAt: string;
  endsAt: string;
}

export interface ScheduleProposal {
  expectedVersion: number;
  changes: ScheduleChange[];
}

export interface ScheduleCommit extends ScheduleProposal, Confirmation {
  previewToken: string;
}

export interface ScheduleSegment {
  kind: 'plannedLive' | 'replay' | 'reserved' | 'gap';
  airingId?: string | null;
  programId?: string | null;
  title?: string | null;
}

export interface ScheduleImpact {
  gameId: number;
  programmingDate: string;
  startsAt: string;
  endsAt: string;
  before: ScheduleSegment;
  after: ScheduleSegment;
}

export interface SchedulePreview extends ScheduleProposal {
  serverTime: string;
  expiresAt: string;
  previewToken: string;
  impacts: ScheduleImpact[];
}

export function validRequestId(value: string): boolean {
  return typeof value === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000';
}

// .NET may serialize a seventh fractional digit. PostgreSQL requires that digit to be zero.
export function utcMicros(value: string): bigint | null {
  if (typeof value !== 'string' || value.startsWith('0001-') || value.startsWith('0000-')) return null;
  const match = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.(\d{1,6})0?)?(?:Z|\+00:00)$/.exec(value);
  const date = match && parseUtcDate(value);
  if (!match || !date || date.toISOString().slice(0, 19) !== value.slice(0, 19)) return null;
  const remainder = (match[1] ?? '').padEnd(6, '0').slice(3);
  return BigInt(date.getTime()) * 1000n + BigInt(remainder);
}
