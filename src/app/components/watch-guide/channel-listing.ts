import { GuideProvider, LiveStream, LiveWindow, ReplaySlot, ReservedSlot } from '../../services/watch-guide.models';
import type { GuideCorrections } from './guide-corrections';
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

function interval(start: Date, end: Date) {
  const nextDay = date.format(start) !== date.format(end);
  return {
    start: start.getTime(), end: end.getTime(),
    airtime: start.getTimezoneOffset() === end.getTimezoneOffset()
      ? shortTime.formatRange(start, end) : time.format(start) + ' – ' + time.format(end),
    when: date.format(start) + ' · ' + time.format(start) + ' – ' +
      (nextDay ? date.format(end) + ' · ' : '') + time.format(end)
  };
}

function slotListing(slot: ReplaySlot | ReservedSlot | WeekProgram) {
  const kind = 'kind' in slot ? slot.kind : 'video' in slot ? 'replay' : 'reserved';
  return {
    ...interval(timestamp(slot.startsAt), timestamp(slot.endsAt)),
    key: 'airingId' in slot ? slot.airingId : slot.startsAt,
    reserved: kind === 'reserved', planned: kind === 'plannedLive', confirmed: false,
    title: 'title' in slot ? slot.title : 'video' in slot ? slot.video.title : 'Reserved window',
    label: 'video' in slot ? 'Replay · ' + providerName(slot.video.provider) :
      kind === 'plannedLive' ? 'Expected live' : kind === 'reserved' ? 'Reserved' : 'Replay'
  };
}

/** Split display intervals once per snapshot. The original replay clock belongs to /guide. */
export function weekListings(week: ChannelWeek, edits?: GuideCorrections) {
  const airings = new Map<string, WeekProgram>();
  for (const day of week.days) {
    for (const program of day.programs) {
      const slot = edits && program.kind === 'plannedLive' ? edits.project(program as LiveWindow) : program;
      if (slot) airings.set(slot.airingId.toLowerCase(), slot);
    }
  }
  const slots = [...airings.values()].map(slotListing).sort((a, b) => a.start - b.start);
  return protect(slots.filter(slot => !slot.planned), slots.filter(slot => slot.planned));
}

type Listing = ReturnType<typeof slotListing>;

/** Keep only the parts outside an exclusive window, including for older weekly snapshots. */
function protect(slots: Listing[], live: Listing[]) {
  if (!live.length) return slots;
  const result = [...live];
  let first = 0;
  for (const slot of slots) {
    if (slot.planned && live.some(owner => owner.key === slot.key ||
        (owner.start < slot.end && slot.start < owner.end))) continue;
    let cursor = slot.start;
    const addGap = (end: number) => {
      if (cursor >= end) return;
      result.push(cursor === slot.start && end === slot.end ? slot : {
        ...slot, ...interval(new Date(cursor), new Date(end)), key: slot.key + ':' + cursor
      });
    };
    while (first < live.length && live[first].end <= cursor) first++;
    for (let i = first; i < live.length && live[i].start < slot.end; i++) {
      const broadcast = live[i];
      addGap(broadcast.start);
      cursor = broadcast.end;
    }
    addGap(slot.end);
  }
  return result.sort((a, b) => a.start - b.start);
}

/** Only Junes chooses the current program. Upcoming items are informational. */
export function channelListing(row: GuideRow, index: number, selectedLive: LiveStream | null, weekly?: WeeklyListing) {
  const guide = row.guide;
  const now = guide ? timestamp(guide.serverTime).getTime() : row.clock ?? 0;
  const window = guide?.liveWindow;
  const owner = row.owner ?? (window && Date.parse(window.startsAt) <= now ? window : undefined);
  const kind = owner && !guide ? 'reserved' : guide?.kind ?? row.status;
  const live = guide?.live ?? [];
  const stream = live.length === 1 ? live[0] : selectedLive;
  const selection = guide?.missedStart?.selection;
  const backup = selection === 'backup-live' ? 'Backup live' : selection === 'backup-replay' ? 'Backup replay' : null;
  const plan = guide ? [...guide.slots, ...guide.reservations].map(slotListing)
    .filter(slot => slot.end > now).sort((a, b) => a.start - b.start) : [];
  const scheduled = plan.find(slot => slot.start <= now);
  const reservation = owner ? slotListing(owner) : null;
  // A backup replay has its own clipped interval. A backup live feed has no published start time.
  const current = reservation && !backup ? reservation : kind === 'replay' || kind === 'reserved' ? scheduled : null;
  const when = current?.when ?? '';
  const airtime = current ? time.formatRange(current.start, current.end) : '';
  const reserved = kind === 'reserved';
  let title: string, label: string, standby: StandbyMessage | null = null;
  if (guide?.operatorHalted) {
    title = owner?.title ?? 'Channel standby';
    label = owner ? 'Reserved' : 'Standby';
    standby = { label: 'BROADCAST STANDBY', testPattern: true,
      description: 'Broadcasting is temporarily paused. Coverage will resume here when available.' };
  } else if (kind === 'live') {
    title = owner && !backup ? owner.title : stream ? liveName(stream) : live.length + ' live broadcasts';
    label = stream ? (backup ?? 'Live') + ' · ' + providerName(stream.provider) : 'Live';
  } else if (guide?.replay && (!owner || selection === 'backup-replay')) {
    title = guide.replay.video.title;
    label = (backup ?? 'Replay') + ' · ' + providerName(guide.replay.video.provider);
  } else if (owner) {
    title = owner.title;
    label = 'Reserved';
    standby = {
      label: 'BROADCAST STANDBY', testPattern: true,
      description: 'This time is reserved for ' + title + '. Coverage will start here when available.'
    };
  } else if (kind === 'unavailable') {
    title = 'Channel unavailable';
    label = 'Signal interrupted';
    standby = { label: 'CHANNEL UNAVAILABLE', description: 'We couldn’t check this channel. We’ll try again automatically.' };
  } else if (!guide) {
    title = 'Checking channel…';
    label = 'Tuning in';
    standby = { label: 'TUNING IN', description: 'Checking the latest programming…' };
  } else {
    title = reserved ? 'Reserved window' : 'Channel standby';
    label = reserved ? 'Reserved' : 'Standby';
    // Reservations have no playable source. Only published recordings get a countdown.
    const next = guide.slots.find(slot => timestamp(slot.startsAt).getTime() > now &&
      !row.windows?.some(w => Date.parse(w.startsAt) < Date.parse(slot.endsAt)));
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
  const weekPlan = weekly?.week && row.corrections?.changes.length
    ? weekListings(weekly.week, row.corrections) : weekly?.plan;
  const base = weekly?.week ? weekPlan!.filter(slot => slot.end > listingTime && listingTime < todayEnds) : plan;
  const locks = (row.windows ?? (window ? [window] : [])).map(slotListing);
  // The compact player and local guide have no weekly feed. Show the next
  // reservation across Eastern midnight without locking a draft for playback.
  if (!weekly?.week && window && Date.parse(window.startsAt) > now) {
    const next = row.corrections ? row.corrections.project(window) : window;
    if (next) {
      const listing = slotListing(next);
      if (!locks.some(slot => slot.key === listing.key || (slot.start < listing.end && listing.start < slot.end))) {
        locks.push(listing);
        locks.sort((a, b) => a.start - b.start);
      }
    }
  }
  const display = protect(base, locks).filter(slot => slot.end > listingTime);
  if (owner) {
    const active = display.find(slot => slot.key === owner.airingId);
    if (active) {
      active.confirmed = kind === 'live' && !backup;
      active.reserved = !active.confirmed;
      active.label = active.confirmed ? 'Live now' : 'Reserved · ' + (backup ?? 'Standby');
    }
  } else if (kind === 'live') {
    // Unscheduled live has no program end. Suppress the displaced item without
    // presenting the provider evidence expiry as a scheduled end.
    const index = display.findIndex(slot => slot.start <= listingTime && listingTime < slot.end);
    if (index >= 0) display[index] = {
      ...display[index], title, label: 'Live now', when: 'Live now', airtime: '',
      confirmed: true, planned: false, reserved: false
    };
  }
  const upcoming = weekly ? display : display.filter(slot => slot.start > now);
  const useWeekClock = weekTime > now;
  return {
    id: row.channel.gameId, name: row.channel.name, number: String(index + 1).padStart(2, '0'),
    kind, title, label, when, airtime, standby, upcoming, live, stream, available: !!guide || !!owner, owner,
    plan: display, weekly, todayEnds, backupFor: backup ? reservation : null,
    serverTime: useWeekClock ? weekTime : now > 0 ? now : null,
    observedAt: useWeekClock ? weekly?.observedAt : row.observedAt
  };
}

export type ChannelListing = ReturnType<typeof channelListing>;
