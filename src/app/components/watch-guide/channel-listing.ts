import { GuideProvider, LiveStream, ReplaySlot, ReservedSlot } from '../../services/watch-guide.models';
import { parseUtcDate } from '../../shared/utc-date';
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
const timestamp = (value: string) => parseUtcDate(value)!; // Validated by the Junes reader.

function slotListing(slot: ReplaySlot | ReservedSlot) {
  const start = timestamp(slot.startsAt), end = timestamp(slot.endsAt);
  const nextDay = date.format(start) !== date.format(end);
  return {
    start: start.getTime(),
    title: 'video' in slot ? slot.video.title : 'Reserved window',
    label: 'video' in slot ? 'Replay · ' + providerName(slot.video.provider) : 'Reserved',
    when: date.format(start) + ' · ' + time.format(start) + ' – ' +
      (nextDay ? date.format(end) + ' · ' : '') + time.format(end)
  };
}

/** Only Junes chooses the current program. Upcoming items are informational. */
export function channelListing(row: GuideRow, index: number, selectedLive: LiveStream | null) {
  const guide = row.guide;
  const kind = guide?.kind ?? row.status;
  const live = guide?.live ?? [];
  const stream = selectedLive ?? (live.length === 1 ? live[0] : null);
  const now = guide ? timestamp(guide.serverTime).getTime() : 0;
  const upcoming = guide ? [...guide.slots, ...guide.reservations]
    .filter(item => timestamp(item.startsAt).getTime() > now)
    .map(slotListing).sort((a, b) => a.start - b.start) : [];
  const current = guide?.replay ?? (kind === 'reserved' ? guide?.reservations.find(item =>
    timestamp(item.startsAt).getTime() <= now && timestamp(item.endsAt).getTime() > now) : null);
  const when = current ? slotListing(current).when : '';
  const airtime = current ? time.formatRange(timestamp(current.startsAt), timestamp(current.endsAt)) : '';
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
  return {
    id: row.channel.gameId, name: row.channel.name, number: String(index + 1).padStart(2, '0'),
    kind, title, label, when, airtime, standby, upcoming, live, stream, available: !!guide
  };
}

export type ChannelListing = ReturnType<typeof channelListing>;
