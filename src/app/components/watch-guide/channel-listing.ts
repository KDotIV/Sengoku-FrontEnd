import { GuideProvider, LiveStream, ReplaySlot, ReservedSlot } from '../../services/watch-guide.models';
import { parseUtcDate } from '../../shared/utc-date';
import type { ChannelWeek, WeekProgram } from '../../services/watch-week-contract';
import type { WeeklyListing } from './channel-week.state';
import type { GuideRow } from './watch-guide.state';

export interface StandbyMessage {
  label: string;
  description: string;
  testPattern?: boolean;
  nextReplay?: { title: string; dueAt: number };
}

export function providerName(provider: GuideProvider): string {
  return provider === 'twitch' ? 'Twitch' : 'YouTube';
}

export function liveName(item: LiveStream): string {
  return item.title?.trim() || (item.provider === 'twitch' ? item.key : 'YouTube live stream');
}

const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const shortTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const timestamp = (value: string) => parseUtcDate(value)!; // Validated by the Junes reader.

function slotListing(slot: ReplaySlot | ReservedSlot | WeekProgram) {
  const start = timestamp(slot.startsAt), end = timestamp(slot.endsAt);
  const nextDay = date.format(start) !== date.format(end);
  const kind = 'kind' in slot ? slot.kind : 'video' in slot ? 'replay' : 'reserved';
  return {
    key: 'airingId' in slot ? slot.airingId : slot.startsAt,
    start: start.getTime(), end: end.getTime(),
    reserved: kind === 'reserved', planned: kind === 'plannedLive',
    airtime: start.getTimezoneOffset() === end.getTimezoneOffset()
      ? shortTime.formatRange(start, end) : time.format(start) + ' – ' + time.format(end),
    title: 'title' in slot ? slot.title : 'video' in slot ? slot.video.title : 'Reserved window',
    label: 'video' in slot ? 'Replay · ' + providerName(slot.video.provider) :
      kind === 'plannedLive' ? 'Expected live' : kind === 'reserved' ? 'Reserved' : 'Replay',
    when: date.format(start) + ' · ' + time.format(start) + ' – ' +
      (nextDay ? date.format(end) + ' · ' : '') + time.format(end)
  };
}

export function weekListings(week: ChannelWeek) {
  const airings = new Map<string, WeekProgram>();
  for (const day of week.days) {
    for (const program of day.programs) airings.set(program.airingId.toLowerCase(), program);
  }
  return [...airings.values()].map(slotListing).sort((a, b) => a.start - b.start);
}

/** Only Junes chooses the current program. Upcoming items are informational. */
export function channelListing(row: GuideRow, index: number, selectedLive: LiveStream | null, weekly?: WeeklyListing) {
  const guide = row.guide;
  const kind = guide?.kind ?? row.status;
  const live = guide?.live ?? [];
  const stream = selectedLive ?? (live.length === 1 ? live[0] : null);
  const now = guide ? timestamp(guide.serverTime).getTime() : 0;
  const plan = guide ? [...guide.slots, ...guide.reservations].map(slotListing)
    .filter(slot => slot.end > now).sort((a, b) => a.start - b.start) : [];
  const scheduled = plan.find(slot => slot.start <= now);
  const current = kind === 'replay' || kind === 'reserved' ? scheduled : null;
  const when = current?.when ?? '';
  const airtime = current ? time.formatRange(current.start, current.end) : '';
  const reserved = kind === 'reserved';
  let title: string, label: string, standby: StandbyMessage | null = null;
  if (kind === 'live') {
    title = stream ? liveName(stream) : live.length + ' live broadcasts';
    label = stream ? 'Live · ' + providerName(stream.provider) : 'Live';
  } else if (guide?.replay) {
    title = guide.replay.video.title;
    label = 'Replay · ' + providerName(guide.replay.video.provider);
  } else if (kind === 'unavailable') {
    title = 'Guide unavailable';
    label = 'Signal interrupted';
    standby = { label: 'GUIDE UNAVAILABLE', description: 'We couldn’t check this channel. The guide will try again automatically.' };
  } else if (!guide) {
    title = 'Checking channel…';
    label = 'Tuning in';
    standby = { label: 'TUNING IN', description: 'Checking the latest programming…' };
  } else {
    title = reserved ? 'Reserved window' : 'Channel standby';
    label = reserved ? 'Reserved' : 'Standby';
    // Reservations have no playable source. Only published recordings get a countdown.
    const next = guide.slots.find(slot => timestamp(slot.startsAt).getTime() > now);
    standby = {
      label: reserved ? 'RESERVED WINDOW' : 'BROADCAST STANDBY',
      description: reserved ? 'This time is reserved for coverage. No stream is available yet.' :
        'No upcoming replay is scheduled.',
      testPattern: true,
      nextReplay: next && row.observedAt !== undefined ? {
        title: next.video.title,
        dueAt: row.observedAt + (timestamp(next.startsAt).getTime() - now)
      } : undefined
    };
  }
  const weekTime = weekly?.week ? timestamp(weekly.week.serverTime).getTime() : 0;
  const listingTime = Math.max(now, weekTime);
  const todayEnds = weekly?.week ? timestamp(weekly.week.days[0].endsAt).getTime() : 0;
  const display = weekly ? weekly.plan.filter(slot => slot.end > listingTime && listingTime < todayEnds) : plan;
  const upcoming = weekly ? display : display.filter(slot => slot.start > now);
  const useWeekClock = weekTime > now;
  return {
    id: row.channel.gameId, name: row.channel.name, number: String(index + 1).padStart(2, '0'),
    kind, title, label, when, airtime, standby, upcoming, live, stream, available: !!guide,
    plan: display, weekly, todayEnds,
    interrupted: !weekly && kind === 'live' ? scheduled : undefined,
    serverTime: useWeekClock ? weekTime : guide ? now : null,
    observedAt: useWeekClock ? weekly?.observedAt : row.observedAt
  };
}

export type ChannelListing = ReturnType<typeof channelListing>;
