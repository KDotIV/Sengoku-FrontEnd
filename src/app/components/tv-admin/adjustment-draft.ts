import { utcMicros } from '../../services/tv-operations.models';
import type { OperatorGame, OperatorWindow, ScheduleChange } from '../../services/tv-operations.models';

const dayMicros = 86_400_000_000n;

function interval(startsAt: string, endsAt: string) {
  const start = utcMicros(startsAt), end = utcMicros(endsAt);
  return start !== null && end !== null && start < end && end - start <= dayMicros
    ? { start, end } : null;
}

// This is an eligibility hint only. Junes rechecks claims and competing slots on the server.
function adjustmentKind(game: OperatorGame, window: OperatorWindow, now: number) {
  if (!Number.isFinite(now) || !Number.isSafeInteger(game.scheduleRevision) ||
      game.scheduleRevision <= 0 || game.scheduleRevision === Number.MAX_SAFE_INTEGER) return null;
  const bounds = interval(window.startsAt, window.endsAt);
  const at = BigInt(Math.round(now * 1000));
  if (!bounds || bounds.end <= at) return null;
  const current = game.current;
  if (bounds.start > at) return current?.airingId === window.airingId ? null : 'future';
  return game.state === 'live' && current?.airingId === window.airingId &&
    current.programId === window.programId && utcMicros(current.startsAt) === bounds.start &&
    utcMicros(current.endsAt) === bounds.end ? 'extension' : null;
}

export function canAdjust(game: OperatorGame, window: OperatorWindow, now: number): boolean {
  return adjustmentKind(game, window, now) !== null;
}

/** Re-evaluate both clocks after a reload or while the plan is open for review. */
export function stillAdjustable(game: OperatorGame, change: ScheduleChange, now: number): boolean {
  const slot = game.windows.find(w => w.airingId === change.airingId);
  if (!slot || game.gameId !== change.gameId || game.scheduleRevision !== change.expectedScheduleRevision ||
      slot.programId !== change.programId || utcMicros(slot.startsAt) !== utcMicros(change.originalStartsAt) ||
      utcMicros(slot.endsAt) !== utcMicros(change.originalEndsAt)) return false;
  const kind = adjustmentKind(game, slot, now);
  const proposed = interval(change.startsAt, change.endsAt);
  if (!kind || !proposed) return false;
  return kind === 'future' ? proposed.start > BigInt(Math.round(now * 1000))
    : proposed.start === utcMicros(slot.startsAt) && proposed.end > utcMicros(slot.endsAt)!;
}

// Whole minutes change only the UTC calendar and clock. Copy the original fractional
// seconds and offset verbatim because a Date round trip would truncate microseconds.
function shift(value: string, minutes: number): string | null {
  const date = new Date(Date.parse(value) + minutes * 60_000);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return null;
  return date.toISOString().slice(0, 19) + value.slice(19);
}

export function draftChange(game: OperatorGame, window: OperatorWindow,
                            startDeltaMinutes: number, endDeltaMinutes: number, now: number): ScheduleChange | string {
  const kind = adjustmentKind(game, window, now);
  if (!kind) return 'Select a future reservation or a confirmed original that is live now.';
  if (!Number.isSafeInteger(startDeltaMinutes) || !Number.isSafeInteger(endDeltaMinutes)) {
    return 'Enter whole minutes for both adjustments.';
  }
  if (startDeltaMinutes === 0 && endDeltaMinutes === 0) return 'Change the start or end time.';
  if (kind === 'extension' && (startDeltaMinutes !== 0 || endDeltaMinutes <= 0)) {
    return 'Keep the live start unchanged and extend the end time.';
  }
  const startsAt = shift(window.startsAt, startDeltaMinutes);
  const endsAt = shift(window.endsAt, endDeltaMinutes);
  if (!startsAt || !endsAt) return 'Choose valid start and end times.';
  const proposed = interval(startsAt, endsAt);
  if (!proposed) return 'The end must follow the start by at most 24 hours.';
  if (kind === 'future' && proposed.start <= BigInt(Math.round(now * 1000))) {
    return 'The new start must still be in the future.';
  }
  return {
    gameId: game.gameId, airingId: window.airingId, programId: window.programId,
    expectedScheduleRevision: game.scheduleRevision,
    originalStartsAt: window.startsAt, originalEndsAt: window.endsAt, startsAt, endsAt
  };
}

/** Only strict future trims qualify for editSlot. Other adjustments require a preview. */
export function canTrim(change: ScheduleChange, now: number): boolean {
  const original = interval(change.originalStartsAt, change.originalEndsAt);
  const proposed = interval(change.startsAt, change.endsAt);
  return !!original && !!proposed && Number.isFinite(now) && original.start > BigInt(Math.round(now * 1000)) &&
    original.start <= proposed.start && proposed.end <= original.end &&
    (original.start < proposed.start || proposed.end < original.end);
}
