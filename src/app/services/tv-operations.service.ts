import { Injectable } from '@angular/core';
import { defer, map, Observable } from 'rxjs';
import { dateOnly } from '../shared/date-only';
import { tvAdminEnabled, tvAdministrator } from '../shared/tv-admin-enabled';
import { AccountIdentity, UserService } from './user.service';
import {
  OperatorCommand, OperatorGame, OperatorReceipt, OperatorStatus, OperatorWindow, ScheduleChange, ScheduleCommit,
  ScheduleImpact, SchedulePreview, ScheduleProposal, ScheduleSegment, utcMicros, validRequestId
} from './tv-operations.models';

const path = '/admin/junes/operations';
const version = (value: number) => Number.isSafeInteger(value) && value >= 0;
const gameId = (value: number) => Number.isInteger(value) && value > 0 && value <= 2147483647;
const token = (value: string) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,1024}$/.test(value);
const text = (value: string) => typeof value === 'string' && !!value.trim() && !/\p{Cc}/u.test(value);

function interval(start: string, end: string, editable = false): boolean {
  const from = utcMicros(start), to = utcMicros(end);
  return from !== null && to !== null && from < to && (!editable || to - from <= 86_400_000_000n);
}

function windowValid(item: OperatorWindow): boolean {
  return !!item && validRequestId(item.airingId) && validRequestId(item.programId) && text(item.title) &&
    interval(item.startsAt, item.endsAt);
}

function gameValid(game: OperatorGame): boolean {
  return !!game && gameId(game.gameId) && version(game.guideVersion) && version(game.scheduleRevision) &&
    text(game.state) && typeof game.canMarkDelayed === 'boolean' &&
    Array.isArray(game.windows) && game.windows.length <= 64 && game.windows.every(windowValid) &&
    (game.current == null || windowValid(game.current)) && (game.next == null || windowValid(game.next)) &&
    (game.scheduleObservedAt == null || utcMicros(game.scheduleObservedAt) !== null) &&
    (game.scheduleUpdatedAt == null || utcMicros(game.scheduleUpdatedAt) !== null);
}

function readStatus(raw: unknown): OperatorStatus {
  const status = raw as OperatorStatus;
  if (!status || !version(status.version) || !version(status.refreshVersion) || !version(status.completedRefresh) ||
      (status.appliedVersion != null && !version(status.appliedVersion)) || utcMicros(status.serverTime) === null ||
      (status.heartbeatAt != null && utcMicros(status.heartbeatAt) === null) ||
      [status.apiReady, status.workerFresh, status.synchronized, status.halted, status.draining].some(x => typeof x !== 'boolean') ||
      !Array.isArray(status.games) || !status.games.every(gameValid) ||
      new Set(status.games.map(game => game.gameId)).size !== status.games.length ||
      Object.hasOwn(status, 'latest')) {
    throw new Error('The TV_FGC status was incomplete. Reload before making a change.');
  }
  return status;
}

function readReceipt(raw: unknown, requestId: string, action?: OperatorReceipt['action'], expectedVersion?: number): OperatorReceipt {
  const receipt = raw as OperatorReceipt;
  if (!receipt || !validRequestId(receipt.requestId) || receipt.requestId.toLowerCase() !== requestId.toLowerCase() ||
      !version(receipt.version) || receipt.version === 0 || !version(receipt.refreshVersion) ||
      typeof receipt.halted !== 'boolean' || utcMicros(receipt.serverTime) === null ||
      !['markDelayed', 'editSlot', 'adjustSchedule', 'refresh', 'halt', 'resume'].includes(receipt.action) ||
      (action !== undefined && receipt.action !== action) ||
      (expectedVersion !== undefined && receipt.version !== expectedVersion + 1)) {
    throw new Error('The TV_FGC decision could not be confirmed. Check the receipt and current status.');
  }
  return receipt;
}

function segmentValid(item: ScheduleSegment): boolean {
  return !!item && ['plannedLive', 'replay', 'reserved', 'gap'].includes(item.kind) &&
    (item.airingId == null || validRequestId(item.airingId)) && (item.programId == null || validRequestId(item.programId)) &&
    (item.title == null || text(item.title));
}

function impactValid(item: ScheduleImpact): boolean {
  return !!item && gameId(item.gameId) && typeof item.programmingDate === 'string' &&
    dateOnly(item.programmingDate) === item.programmingDate && interval(item.startsAt, item.endsAt) &&
    segmentValid(item.before) && segmentValid(item.after);
}

function matches(change: ScheduleChange, requested: ScheduleChange): boolean {
  return !!change && change.gameId === requested.gameId && change.expectedScheduleRevision === requested.expectedScheduleRevision &&
    validRequestId(change.airingId) && change.airingId.toLowerCase() === requested.airingId.toLowerCase() &&
    validRequestId(change.programId) && change.programId.toLowerCase() === requested.programId.toLowerCase() &&
    utcMicros(change.originalStartsAt) === utcMicros(requested.originalStartsAt) &&
    utcMicros(change.originalEndsAt) === utcMicros(requested.originalEndsAt) &&
    utcMicros(change.startsAt) === utcMicros(requested.startsAt) && utcMicros(change.endsAt) === utcMicros(requested.endsAt);
}

function readPreview(raw: unknown, proposal: ScheduleProposal): SchedulePreview {
  const preview = raw as SchedulePreview;
  if (!preview || preview.expectedVersion !== proposal.expectedVersion || !token(preview.previewToken) ||
      !interval(preview.serverTime, preview.expiresAt) || !Array.isArray(preview.changes) ||
      preview.changes.length !== proposal.changes.length ||
      !preview.changes.every((change, index) => matches(change, proposal.changes[index])) ||
      !Array.isArray(preview.impacts) || preview.impacts.length > 512 ||
      !preview.impacts.every(item => impactValid(item) && proposal.changes.some(c => c.gameId === item.gameId)) ||
      !proposal.changes.every(change => preview.impacts.some(i => i.gameId === change.gameId))) {
    throw new Error('The returned schedule preview could not be verified. Review the proposed changes again.');
  }
  return preview;
}

function invalid(): never {
  throw new Error('Review the TV_FGC decision, schedule and confirmation before submitting.');
}

// Snapshot only the Provider fields before the asynchronous CSRF read.
function target(item: OperatorCommand | ScheduleChange) {
  const { gameId: id, airingId, programId, expectedScheduleRevision, originalStartsAt, originalEndsAt } = item;
  if (!gameId(id) || !validRequestId(airingId) || !validRequestId(programId) || !version(expectedScheduleRevision) ||
      expectedScheduleRevision === 0 || expectedScheduleRevision === Number.MAX_SAFE_INTEGER ||
      !interval(originalStartsAt, originalEndsAt, true)) invalid();
  return { gameId: id, airingId, programId, expectedScheduleRevision, originalStartsAt, originalEndsAt };
}

function changedBounds(item: OperatorCommand | ScheduleChange, trim: boolean) {
  const { startsAt, endsAt } = item;
  if (!startsAt || !endsAt || !interval(startsAt, endsAt, true)) invalid();
  const start = utcMicros(startsAt)!, end = utcMicros(endsAt)!;
  const oldStart = utcMicros(item.originalStartsAt)!, oldEnd = utcMicros(item.originalEndsAt)!;
  if ((start === oldStart && end === oldEnd) || (trim && (start < oldStart || end > oldEnd))) invalid();
  return { startsAt, endsAt };
}

function proposalBody({ expectedVersion, changes }: ScheduleProposal): ScheduleProposal {
  if (!version(expectedVersion) || expectedVersion === Number.MAX_SAFE_INTEGER ||
      !Array.isArray(changes) || !changes.length || changes.length > 32) invalid();
  const targets = new Set<string>();
  return { expectedVersion, changes: changes.map(change => {
    const fields = target(change);
    const key = fields.gameId + '/' + fields.airingId.toLowerCase();
    if (targets.has(key)) invalid();
    targets.add(key);
    return { ...fields, ...changedBounds(change, false) };
  }) };
}

function confirmation({ requestId, reason, confirm }: OperatorCommand | ScheduleCommit) {
  if (!validRequestId(requestId) || !text(reason) || reason.length > 300 || confirm !== true) invalid();
  return { requestId, reason, confirm };
}

@Injectable({ providedIn: 'root' })
export class TvOperationsService {
  constructor(private readonly users: UserService) {}

  status(): Observable<OperatorStatus> {
    return this.asAdmin(() => this.users.authenticatedGet<unknown>(path + '/status').pipe(map(readStatus)));
  }

  receipt(requestId: string): Observable<OperatorReceipt> {
    return this.asAdmin(() => {
      if (!validRequestId(requestId)) invalid();
      return this.users.authenticatedGet<unknown>(path + '/receipts/' + requestId).pipe(
        map(value => readReceipt(value, requestId)));
    });
  }

  command(command: OperatorCommand): Observable<OperatorReceipt> {
    return this.asAdmin(actor => {
      const { action, expectedVersion } = command;
      if (!version(expectedVersion) || expectedVersion === Number.MAX_SAFE_INTEGER ||
          (action !== 'markDelayed' && action !== 'editSlot') ||
          (action === 'markDelayed' && (command.startsAt !== undefined || command.endsAt !== undefined))) invalid();
      const body = { action, expectedVersion, ...confirmation(command), ...target(command),
        ...(action === 'editSlot' ? changedBounds(command, true) : {}) };
      return this.users.protectedPost<unknown>(path + '/commands', body, actor).pipe(
        map(value => readReceipt(value, body.requestId, action, expectedVersion)));
    });
  }

  preview(proposal: ScheduleProposal): Observable<SchedulePreview> {
    return this.asAdmin(actor => {
      const body = proposalBody(proposal);
      return this.users.protectedPost<unknown>(path + '/adjustments/preview', body, actor).pipe(
        map(value => readPreview(value, body)));
    });
  }

  commit(commit: ScheduleCommit): Observable<OperatorReceipt> {
    return this.asAdmin(actor => {
      if (!token(commit.previewToken)) invalid();
      const body = { ...proposalBody(commit), ...confirmation(commit), previewToken: commit.previewToken };
      return this.users.protectedPost<unknown>(path + '/adjustments/commit', body, actor).pipe(
        map(value => readReceipt(value, body.requestId, 'adjustSchedule', body.expectedVersion)));
    });
  }

  private asAdmin<T>(request: (actor: AccountIdentity) => Observable<T>): Observable<T> {
    const actor = this.users.account();
    const check = () => {
      const current = this.users.account();
      if (!tvAdminEnabled() || this.users.sessionError() || !tvAdministrator(actor) || !tvAdministrator(current) ||
          current.userId !== actor.userId || current.playerId !== actor.playerId) {
        throw new Error('An active administrator session is required.');
      }
      return actor;
    };
    return defer(() => {
      return request(check()).pipe(map(value => { check(); return value; }));
    });
  }
}
