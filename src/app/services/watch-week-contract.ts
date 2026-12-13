import { eastern, easternDate, easternMidnight } from '../shared/programming-date';
import { parseUtcDate } from '../shared/utc-date';

export interface WeekInterval { startsAt: string; endsAt: string; }

export interface WeekProgram extends WeekInterval {
  airingId: string;
  programId: string;
  kind: 'replay' | 'reserved' | 'plannedLive';
  title: string;
}

export interface WeekDay extends WeekInterval {
  date: string;
  status: 'locked' | 'draft';
  coverage: 'empty' | 'partial' | 'full';
  gaps: WeekInterval[];
  programs: WeekProgram[];
}

export interface ChannelWeek {
  gameId: number;
  serverTime: string;
  timeZone: typeof eastern;
  scheduleRevision: number;
  updatedAt: string;
  nextRefreshAt: string;
  days: WeekDay[];
}

const dayMs = 86_400_000;
const maxPrograms = 512;

function invalid(): never {
  throw new Error('The weekly schedule response was invalid.');
}

function instant(value: string): number {
  if (typeof value !== 'string' || !/(Z|\+00:00)$/.test(value)) return invalid();
  const date = parseUtcDate(value);
  if (!date || date.toISOString().slice(0, 19) !== value.slice(0, 19)) return invalid();
  return date.getTime();
}

function validId(id: string): boolean {
  return typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) &&
    id !== '00000000-0000-0000-0000-000000000000';
}

function programBounds(item: WeekProgram): { from: number; to: number } {
  if (!item || !validId(item.airingId) || !validId(item.programId) ||
      (item.kind !== 'replay' && item.kind !== 'reserved' && item.kind !== 'plannedLive') ||
      typeof item.title !== 'string' || !item.title || item.title.length > 200 ||
      item.title.trim() !== item.title || /\p{Cc}/u.test(item.title)) invalid();
  const from = instant(item.startsAt), to = instant(item.endsAt);
  if (to <= from || to - from > (item.kind === 'reserved' ? 7 : 1) * dayMs) invalid();
  return { from, to };
}

/** The current or next /guide window reserves time. Only the selection confirms playback. */
export function validateLiveWindow(value: unknown, now: number): asserts value is WeekProgram & { kind: 'plannedLive' } {
  const item = value as WeekProgram;
  if (!Number.isFinite(now) || item?.kind !== 'plannedLive' || programBounds(item).to <= now) invalid();
}

interface OccupiedInterval { from: number; to: number; kind: WeekProgram['kind']; }

function matchesCoverage(day: WeekDay, start: number, end: number, intervals: OccupiedInterval[], legacy: boolean): boolean {
  let cursor = start, gapIndex = 0, occupied = false;
  const matchesGap = (until: number) => {
    if (until === cursor) return true;
    const gap = day.gaps[gapIndex++];
    return !!gap && instant(gap.startsAt) === cursor && instant(gap.endsAt) === until;
  };
  for (const { from, to, kind } of intervals) {
    // Earlier snapshots placed live over fallback, and only replays counted toward coverage.
    if (legacy && kind === 'plannedLive') continue;
    if (from < cursor || !matchesGap(from)) return false;
    cursor = to;
    occupied ||= !legacy || kind === 'replay';
  }
  if (!matchesGap(end) || day.gaps.length !== gapIndex) return false;
  return day.coverage === (!occupied ? 'empty' : gapIndex ? 'partial' : 'full');
}

function validateDay(day: WeekDay, start: number, end: number, airings: Map<string, WeekProgram>): OccupiedInterval[] {
  if (!Array.isArray(day.programs) || day.programs.length > maxPrograms || !Array.isArray(day.gaps)) invalid();
  let liveEnd = start, previousStart = -Infinity;
  const intervals: OccupiedInterval[] = [];
  for (const item of day.programs) {
    const { from, to } = programBounds(item);
    if (from < previousStart || from >= end || to <= start) invalid();
    previousStart = from;
    const key = item.airingId.toLowerCase();
    const prior = airings.get(key);
    if (prior && (prior.programId !== item.programId || prior.title !== item.title || prior.kind !== item.kind ||
        prior.startsAt !== item.startsAt || prior.endsAt !== item.endsAt)) invalid();
    airings.set(key, item);
    if (airings.size > maxPrograms) invalid();

    if (item.kind === 'plannedLive') {
      if (Math.max(start, from) < liveEnd) invalid();
      liveEnd = to;
    }
    intervals.push({ from: Math.max(start, from), to: Math.min(end, to), kind: item.kind });
  }
  return intervals;
}

/** Validate one atomic display snapshot. Only /guide can select playable media. */
export function readChannelWeek(value: unknown, requestedGameId: number): ChannelWeek {
  const week = value as ChannelWeek | null;
  if (!week || week.gameId !== requestedGameId || !Number.isSafeInteger(week.gameId) || week.gameId < 1 ||
      !Number.isSafeInteger(week.scheduleRevision) || week.scheduleRevision < 1 || week.timeZone !== eastern ||
      !Array.isArray(week.days) || week.days.length !== 7) return invalid();
  const now = instant(week.serverTime), updated = instant(week.updatedAt), refresh = instant(week.nextRefreshAt);
  const today = easternDate(now);
  if (updated < easternMidnight(today) || updated > now || refresh <= now ||
      refresh > Math.min(now + 300_000, easternMidnight(today + dayMs))) invalid();

  const airings = new Map<string, WeekProgram>();
  // During rollout a snapshot must follow one set of coverage rules for all seven days.
  let exclusive = true, legacy = true;
  for (const [index, day] of week.days.entries()) {
    const date = today + index * dayMs;
    const start = easternMidnight(date), end = easternMidnight(date + dayMs);
    if (!day || day.date !== new Date(date).toISOString().slice(0, 10) ||
        day.status !== (index === 0 ? 'locked' : 'draft') ||
        instant(day.startsAt) !== start || instant(day.endsAt) !== end) invalid();
    const intervals = validateDay(day, start, end, airings);
    exclusive &&= matchesCoverage(day, start, end, intervals, false);
    legacy &&= matchesCoverage(day, start, end, intervals, true);
    if (!exclusive && !legacy) invalid();
  }
  // Each occurrence must appear exactly once on every Eastern day it touches.
  for (const day of week.days) {
    const from = instant(day.startsAt), to = instant(day.endsAt);
    const expected = [...airings.values()].filter(p => instant(p.startsAt) < to && instant(p.endsAt) > from);
    if (day.programs.length !== expected.length) invalid();
  }
  return week;
}
