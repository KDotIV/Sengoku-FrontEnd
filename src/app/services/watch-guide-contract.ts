import { parseUtcDate } from '../shared/utc-date';
import { validateLiveWindow } from './watch-week-contract';
import { ChannelGuide, GuideProvider, isPlaybackId, LiveStream, MissedStart, ReplaySlot, ReservedSlot } from './watch-guide.models';

function invalid(): never {
  throw new Error('The channel guide response was invalid.');
}

function instant(value: unknown): number {
  if (typeof value !== 'string' || !/(Z|\+00:00)$/.test(value) || /^000[01]-/.test(value)) return invalid();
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
  const start = instant(slot.startsAt), end = instant(slot.endsAt);
  const verified = instant(video.verifiedAt), expiry = instant(video.validUntil);
  const source = instant(slot.sourceStartsAt ?? slot.startsAt);
  const sourceEnd = source + video.durationSeconds * 1000;
  if (source > start || end > sourceEnd || (slot.sourceStartsAt == null && end !== sourceEnd) ||
      verified > Math.min(source, published) || expiry <= now || expiry < sourceEnd ||
      expiry - verified > 86_400_000) return invalid();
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

function validateReplay(guide: ChannelGuide, slot: ReplaySlot | undefined, transition: number | null): void {
  const replay = guide.replay;
  if (!slot || !replay || !replay.video || typeof replay.video !== 'object' ||
      replay.startsAt !== slot.startsAt || replay.endsAt !== slot.endsAt ||
      (replay.sourceStartsAt ?? null) !== (slot.sourceStartsAt ?? null) ||
      transition !== instant(slot.endsAt) ||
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
  const { kind, live, replay, offsetSeconds, missedStart } = guide;
  if (kind !== 'replay' && (replay !== null || offsetSeconds !== null)) return invalid();
  const owner = guide.liveWindow;
  if (owner != null) validateLiveWindow(owner, now);
  if (missedStart !== undefined) validateMissedStart(guide, missedStart);
  let boundary = Infinity;
  if (owner != null) {
    const start = instant(owner.startsAt), end = instant(owner.endsAt);
    if (start <= now) {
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
        validateReplay(guide, slot, transition);
        return guide;
      }
      // A protected slot can exist even before the first replay publication.
      const [hold] = guide.reservations;
      if (instant(guide.startsAt) !== start || instant(guide.endsAt) !== end ||
          (guide.publishedAt !== null && instant(guide.publishedAt) > now) ||
          guide.slots.length || guide.reservations.length !== 1 || !hold ||
          instant(hold.startsAt) !== start || instant(hold.endsAt) !== end) return invalid();
      if (kind === 'live' && live.length === 1 && transition === Math.min(end, validateLive(live[0], now))) return guide;
      if (kind === 'reserved' && !live.length && transition === end) return guide;
      return invalid();
    }
    boundary = start;
    if (transition === null || transition > start) return invalid();
  }
  validatePlan(guide, now);
  if (owner && guide.slots.some(slot => instant(slot.startsAt) < instant(owner.endsAt) &&
      instant(slot.endsAt) > boundary)) return invalid();
  if (kind === 'live') {
    if (!live.length || transition !== Math.min(boundary, ...live.map(stream => validateLive(stream, now))) ||
        new Set(live.map(stream => stream.provider + ':' + stream.sessionId)).size !== live.length) return invalid();
    return guide;
  }
  if (live.length) return invalid();
  const current = (item: ReservedSlot) => Date.parse(item.startsAt) <= now && now < Date.parse(item.endsAt);
  const reservation = guide.reservations.find(current);
  const slot = guide.slots.find(current);
  if (kind === 'replay') {
    validateReplay(guide, slot, transition);
  } else if (kind === 'reserved') {
    if (!reservation || transition !== Math.min(boundary, Date.parse(reservation.endsAt))) return invalid();
  } else if (kind !== 'empty' || slot || reservation ||
      (guide.startsAt === null ? transition !== (owner ? boundary : null) : transition === null)) {
    return invalid();
  }
  return guide;
}
