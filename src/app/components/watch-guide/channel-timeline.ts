import { eastern, easternDate, easternMidnight } from '../../shared/programming-date';
import type { ChannelListing } from './channel-listing';

const hour = 3_600_000;
const duration = 5 * hour;
const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const offsetTick = new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZoneName: 'shortOffset' });
const minuteTick = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const tick = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });
const weekday = new Intl.DateTimeFormat(undefined, { timeZone: eastern, weekday: 'short' });
const tabDate = new Intl.DateTimeFormat(undefined, {
  timeZone: eastern, weekday: 'short', month: 'short', day: 'numeric'
});

/** Use one clock for all rows. Never substitute the device clock when guides are missing. */
export function guideTime(channels: ChannelListing[], elapsed: number): number | null {
  let latest: number | null = null;
  let observed = -Infinity;
  for (const channel of channels) {
    if (channel.serverTime !== null && channel.observedAt !== undefined && channel.observedAt > observed) {
      observed = channel.observedAt;
      latest = channel.serverTime + Math.max(0, elapsed - observed);
    }
  }
  return latest;
}

function hourStart(now: number) {
  return Math.floor(now / hour) * hour;
}

/** The programming week rolls at Eastern midnight. Only the axis uses local time. */
export function timelineWindow(now: number, requested: number | null) {
  const today = easternDate(now);
  const boundaries = Array.from({ length: 8 }, (_, i) => easternMidnight(today + i * 24 * hour));
  const earliest = hourStart(now);
  const latest = boundaries[7] - duration;
  const start = Math.max(earliest, Math.min(requested ?? earliest, latest));
  const end = start + duration;
  const days = Array.from({ length: 7 }, (_, i) => {
    const at = boundaries[i], until = boundaries[i + 1];
    return {
      at, until, name: weekday.format(at), number: new Date(today + i * 24 * hour).getUTCDate(), label: tabDate.format(at),
      selected: at <= start && start < until, min: Math.max(at, earliest), max: Math.min(until - hour, latest)
    };
  });
  const offsetChanges = new Date(start).getTimezoneOffset() !== new Date(end).getTimezoneOffset();
  const axis = offsetChanges ? offsetTick : new Date(start).getMinutes() ? minuteTick : tick;
  const ticks = Array.from({ length: 6 }, (_, i) => {
    const at = start + i * hour;
    return { at, label: axis.format(at) };
  });
  return {
    start, end, ticks, earliest, latest, days, day: days.find(day => day.selected)!, offsetChanges,
    clock: time.format(now), dates: date.formatRange(start, end - 1),
    times: axis.format(start) + ' – ' + axis.format(end),
    marker: now >= start && now < end ? (now - start) / duration * 100 : null
  };
}

export function firstWindow(channels: ChannelListing[], day: { at: number; until: number; min: number }) {
  const starts = channels.flatMap(item => item.plan.filter(slot => slot.end > day.at && slot.start < day.until)
    .map(slot => slot.start));
  return starts.length ? Math.max(day.min, hourStart(Math.min(...starts))) : day.min;
}

/** Clip the drawing only. The channel schedule retains full titles and real times. */
export function timelineBlocks(channel: ChannelListing, start: number, end: number) {
  return channel.plan.filter(slot => slot.start < end && slot.end > start).map(slot => {
    const left = Math.max(slot.start, start);
    const right = Math.min(slot.end, end);
    const current = !slot.planned && !slot.reserved && channel.serverTime !== null &&
      slot.start <= channel.serverTime && slot.end > channel.serverTime;
    return {
      slot, left: (left - start) / (end - start) * 100, width: (right - left) / (end - start) * 100,
      interrupted: current && channel.kind === 'live',
      playing: current && !channel.weekly && channel.kind === 'replay'
    };
  });
}
