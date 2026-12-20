import { parseUtcDate } from '../shared/utc-date';
import { validateLiveWindow } from './watch-week-contract';
import {
  ChannelGuide, GuideCorrection, GuideProvider, isPlaybackId, LiveStream, MissedStart, ReplaySlot, ReservedSlot
} from './watch-guide.models';

function invalid(): never {
  throw new Error('The channel guide response was invalid.');
}

function instant(value: unknown): number {
  if (typeof value !== 'string' || !/:\d\d(?:\.\d{1,7})?(?:Z|\+00:00)$/.test(value) ||
      /^000[01]-/.test(value)) return invalid();
  const date = parseUtcDate(value);
  // Reject impossible dates that JS would otherwise normalize into the following month.
  if (!date || date.toISOString().slice(0, 19) !== value.slice(0, 19)) return invalid();
  return date.getTime();
}

// Junes compares .NET timestamps before rounding the replay offset down to seconds.
// Preserve the fractional millisecond for grace, proof and exact-second boundaries.
export function elapsedMs(from: string, to: string): number {
  const ms = instant(to) - instant(from);
  const fraction = (value: string) => Number('0.' + (value.match(/\.\d{3}(\d{1,4})/)?.[1] ?? '0'));
  return ms + (fraction(to) - fraction(from));
}

function validId(id: unknown): boolean {
  return typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) &&
    id !== '00000000-0000-0000-0000-000000000000';
}

/** Validate the public wire fields before reconciling a batch against this game's retained locks. */
export function validateCorrections(raw: unknown, gameId: number): asserts raw is GuideCorrection[] {
  if (!Array.isArray(raw) || raw.length > 64 || !Number.isInteger(gameId) || gameId < 1 || gameId > 2147483647) invalid();
  for (const change of raw) {
    if (!change || Object.keys(change).length !== 8 || change.gameId !== gameId ||
        !validId(change.airingId) || !validId(change.programId) ||
        !Number.isSafeInteger(change.version) || change.version < 1) invalid();
    const { originalStartsAt, originalEndsAt, startsAt, endsAt } = change;
    const before = elapsedMs(originalStartsAt, originalEndsAt);
    const after = elapsedMs(startsAt, endsAt);
    if (before <= 0 || before > 86_400_000 || after <= 0 || after > 86_400_000 ||
        (elapsedMs(originalStartsAt, startsAt) === 0 && elapsedMs(originalEndsAt, endsAt) === 0)) invalid();
  }
}

function broadcaster(provider: GuideProvider, id: string): boolean {
  return typeof id === 'string' && (provider === 'twitch' ? /^[1-9]\d{0,18}$/.test(id) : /^UC[A-Za-z0-9_-]{22}$/.test(id));
}

function validateLive(stream: LiveStream, now: number): number {
  if (!stream || !isPlaybackId(stream.provider, stream.key, 'live') ||
      typeof stream.sessionId !== 'string' || !stream.sessionId.trim() ||
      (stream.provider === 'youtube' && stream.sessionId !== stream.key) ||
      (stream.broadcasterId !== null && !broadcaster(stream.provider, stream.broadcasterId)) ||
      (stream.title !== null && typeof stream.title !== 'string') ||
      typeof stream.evidence !== 'string' || !stream.evidence.trim()) return invalid();
  const expiry = instant(stream.expiresAt);
  if (instant(stream.verifiedAt) > now || expiry <= now) return invalid();
  return expiry;
}

function validateRecording(slot: ReplaySlot, gameId: number, published: number, now: number): void {
  const video = slot.video;
  if (!video || video.gameId !== gameId || !Number.isSafeInteger(video.tournamentId) || video.tournamentId < 1 ||
      !isPlaybackId(video.provider, video.videoId, 'replay') || !broadcaster(video.provider, video.broadcasterId) ||
      video.available !== true || !Number.isSafeInteger(video.durationSeconds) || video.durationSeconds < 1 ||
      typeof video.title !== 'string' || !video.title.trim() || video.title.length > 160) return invalid();
  const verified = instant(video.verifiedAt), expiry = instant(video.validUntil);
  const source = slot.sourceStartsAt ?? slot.startsAt;
  const duration = video.durationSeconds * 1000;
  const toEnd = elapsedMs(source, slot.endsAt);
  if (elapsedMs(source, slot.startsAt) < 0 || toEnd > duration || (slot.sourceStartsAt == null && toEnd !== duration) ||
      elapsedMs(video.verifiedAt, source) < 0 || verified > published || expiry <= now ||
      elapsedMs(source, video.validUntil) < duration || elapsedMs(video.verifiedAt, video.validUntil) > 86_400_000) return invalid();
}

function validateIntervals(entries: ReservedSlot[], start: number, end: number): void {
  let cursor = start;
  for (const entry of entries) {
    if (!entry) return invalid();
    const from = instant(entry.startsAt), to = instant(entry.endsAt);
    if (from < cursor || to <= from || to > end) return invalid();
    cursor = to;
  }
}

function validatePlan(guide: ChannelGuide, now: number): void {
  const { startsAt, endsAt, publishedAt, slots, reservations } = guide;
  if (startsAt === null && endsAt === null && publishedAt === null) {
    // A pruned schedule retains its version. Eligible streams may still be present.
    if (slots.length || reservations.length) return invalid();
    return;
  }
  const start = instant(startsAt), end = instant(endsAt), published = instant(publishedAt);
  if (!guide.version || published > now || end <= now || end <= start || end - start > 7 * 86_400_000) return invalid();
  validateIntervals(reservations, start, end);
  validateIntervals(slots, start, end);
  let block = 0;
  for (const slot of slots) {
    validateRecording(slot, guide.gameId, published, now);
    while (block < reservations.length && Date.parse(reservations[block].endsAt) <= Date.parse(slot.startsAt)) block++;
    if (block < reservations.length && Date.parse(reservations[block].startsAt) < Date.parse(slot.endsAt)) return invalid();
  }
}

function validateReplay(guide: ChannelGuide, slot: ReplaySlot | undefined): void {
  const replay = guide.replay;
  if (!slot || !replay || !replay.video || typeof replay.video !== 'object' ||
      replay.startsAt !== slot.startsAt || replay.endsAt !== slot.endsAt ||
      (replay.sourceStartsAt ?? null) !== (slot.sourceStartsAt ?? null) ||
      !guide.nextTransitionAt || elapsedMs(slot.endsAt, guide.nextTransitionAt) !== 0 ||
      guide.offsetSeconds !== Math.floor(elapsedMs(slot.sourceStartsAt ?? slot.startsAt, guide.serverTime) / 1000) ||
      Object.entries(slot.video).some(([key, field]) => Reflect.get(replay.video, key) !== field)) return invalid();
}

function validateMissedStart(guide: ChannelGuide, missed: MissedStart): void {
  const owner = guide.liveWindow;
  if (!owner || !missed || Object.keys(missed).length !== 4 || missed.airingId !== owner.airingId ||
      ![1, 2, 3].includes(missed.revision) || elapsedMs(owner.startsAt, missed.since) < 300_000 ||
      elapsedMs(missed.since, guide.serverTime) < 0) return invalid();
  if (guide.kind === 'reserved' && missed.selection === 'standby') return;
  if (guide.kind === 'replay' && missed.revision === 1 && missed.selection === 'backup-replay') return;
  const stream = guide.live[0];
  if (guide.kind !== 'live' || !stream ||
      !((missed.revision === 2 && missed.selection === 'backup-live') ||
        (missed.revision === 3 && missed.selection === 'original')) ||
      !stream.broadcasterId || !['curated', 'startgg-active-set', 'vip-category'].includes(stream.evidence) ||
      elapsedMs(stream.verifiedAt, guide.serverTime) < 0 || elapsedMs(stream.verifiedAt, stream.expiresAt) > 180_000) return invalid();
}

/** Validate Junes' selection against its own clock and plan. Never infer a fallback on a bad read. */
export function readChannelGuide(value: unknown, requestedGameId: number): ChannelGuide {
  const guide = value as ChannelGuide | null;
  if (!guide || guide.gameId !== requestedGameId || !Number.isSafeInteger(guide.version) ||
      guide.version < 0 || guide.version > 2147483647 ||
      ![guide.slots, guide.reservations, guide.live].every(list => Array.isArray(list) && list.length <= 100)) return invalid();
  const now = instant(guide.serverTime);
  const transition = guide.nextTransitionAt === null ? null : instant(guide.nextTransitionAt);
  if (transition !== null && transition <= now) return invalid();
  const { kind, live, replay, offsetSeconds, missedStart, corrections, operatorHalted } = guide;
  if (corrections !== undefined) validateCorrections(corrections, requestedGameId);
  if (operatorHalted !== undefined && typeof operatorHalted !== 'boolean') return invalid();
  if (kind !== 'replay' && (replay !== null || offsetSeconds !== null)) return invalid();
  const owner = guide.liveWindow;
  if (owner != null) {
    validateLiveWindow(owner, now);
    if (elapsedMs(owner.startsAt, owner.endsAt) > 86_400_000) return invalid();
  }
  // A halt withholds all media while preserving the current reservation and its missed-start decision.
  const active = owner && elapsedMs(owner.startsAt, guide.serverTime) >= 0;
  if (operatorHalted && (kind !== (active ? 'reserved' : 'empty') || guide.publishedAt !== null || guide.slots.length || live.length ||
      (!active && guide.reservations.length))) return invalid();
  if (missedStart !== undefined) validateMissedStart(guide, missedStart);
  let boundary = Infinity;
  if (owner != null) {
    if (active) {
      // Only this explicit exception may expose a recording during a protected window.
      if (missedStart?.selection === 'backup-replay') {
        validatePlan(guide, now);
        const [slot] = guide.slots;
        if (guide.slots.length !== 1 || live.length || guide.reservations.length || !slot.sourceStartsAt ||
            guide.startsAt !== slot.startsAt || guide.endsAt !== slot.endsAt ||
            elapsedMs(slot.startsAt, guide.serverTime) < 0 ||
            elapsedMs(slot.sourceStartsAt, slot.startsAt) !== Math.max(0, elapsedMs(slot.sourceStartsAt, missedStart.since)) ||
            elapsedMs(slot.sourceStartsAt, slot.endsAt) !== Math.min(slot.video.durationSeconds * 1000,
              elapsedMs(slot.sourceStartsAt, owner.endsAt))) return invalid();
        validateReplay(guide, slot);
        return guide;
      }
      // A protected slot can exist even before the first replay publication.
      const [hold] = guide.reservations;
      if (!guide.startsAt || !guide.endsAt || !guide.nextTransitionAt ||
          elapsedMs(owner.startsAt, guide.startsAt) !== 0 || elapsedMs(owner.endsAt, guide.endsAt) !== 0 ||
          (guide.publishedAt !== null && instant(guide.publishedAt) > now) ||
          guide.slots.length || guide.reservations.length !== 1 || !hold ||
          elapsedMs(owner.startsAt, hold.startsAt) !== 0 || elapsedMs(owner.endsAt, hold.endsAt) !== 0) return invalid();
      if (kind === 'live' && live.length === 1) {
        validateLive(live[0], now);
        const expiry = live[0].expiresAt;
        const next = elapsedMs(owner.endsAt, expiry) < 0 ? expiry : owner.endsAt;
        if (elapsedMs(next, guide.nextTransitionAt) === 0) return guide;
      }
      if (kind === 'reserved' && !live.length && elapsedMs(owner.endsAt, guide.nextTransitionAt) === 0) return guide;
      return invalid();
    }
    boundary = instant(owner.startsAt);
    if (!guide.nextTransitionAt || elapsedMs(owner.startsAt, guide.nextTransitionAt) > 0) return invalid();
  }
  validatePlan(guide, now);
  if (owner && guide.slots.some(slot => elapsedMs(slot.startsAt, owner.endsAt) > 0 &&
      elapsedMs(owner.startsAt, slot.endsAt) > 0)) return invalid();
  if (kind === 'live') {
    if (!live.length || transition !== Math.min(boundary, ...live.map(stream => validateLive(stream, now))) ||
        new Set(live.map(stream => stream.provider + ':' + stream.sessionId)).size !== live.length) return invalid();
    return guide;
  }
  if (live.length) return invalid();
  const current = (item: ReservedSlot) =>
    elapsedMs(item.startsAt, guide.serverTime) >= 0 && elapsedMs(guide.serverTime, item.endsAt) > 0;
  const reservation = guide.reservations.find(current);
  const slot = guide.slots.find(current);
  if (kind === 'replay') {
    validateReplay(guide, slot);
  } else if (kind === 'reserved') {
    if (!reservation || transition !== Math.min(boundary, Date.parse(reservation.endsAt))) return invalid();
  } else if (kind !== 'empty' || slot || reservation ||
      (guide.startsAt === null ? transition !== (owner ? boundary : null) : transition === null)) {
    return invalid();
  }
  return guide;
}
