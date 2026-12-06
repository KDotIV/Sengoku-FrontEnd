import { CreateEventFeedRequest, CreateMajorCalendarEdition, EventFeedOptions } from '../../../services/feeds.models';

const integer = (value: number, min: number, max: number) => Number.isSafeInteger(value) && value >= min && value <= max;
export function feedValidation(draft: CreateEventFeedRequest, options: EventFeedOptions): string {
  const f = draft.filter;
  if (!draft.name.trim() || draft.name.length > 100 || /[\x00-\x1f]/.test(draft.name)) return 'Enter a feed name of 1–100 characters.';
  if (!f.gameIds.length || f.gameIds.length > 20 || f.gameIds.some(id => !options.games.some(game => game.id === id))) return 'Select 1–20 available games.';
  if (f.regionIds.some(id => !options.regions.some(region => region.id === id))) return 'Select regions from the catalogue.';
  const states = options.regions.flatMap(region => region.states);
  if ((f.states ?? []).some(state => !states.includes(state))) return 'Choose state codes listed in the region catalogue.';
  if (f.attendance !== 'Online' && !f.regionIds.length && !f.states?.length) return 'Select a region or state for in-person events.';
  if (!integer(f.lookAheadDays, 1, 90) || !integer(f.maxEvents, 1, 10) || !integer(f.minimumEntrants, 0, 1_000_000)) return 'Use 1–90 look-ahead days, 1–10 editions, and 0–1,000,000 minimum entrants.';
  if ((f.city?.length ?? 0) > 100) return 'City must be at most 100 characters.';
  if (!options.supportedProviders.includes('Discord')) return 'Discord is unavailable for this feed.';
  if (draft.cooldownHours != null && !integer(draft.cooldownHours, 0, 168)) return 'Use a whole number of 0–168 hours for the delivery cooldown, or leave it blank.';
  if (!options.schedules.some(schedule => schedule.id === draft.schedule.mode)) return 'Select an available schedule.';
  if (draft.schedule.mode === 'Interval' && !integer(draft.schedule.intervalHours, 1, 168)) return 'Use an interval of 1–168 hours.';
  if (draft.schedule.mode === 'Daily' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.schedule.utcTime)) return 'Enter a daily UTC time in HH:mm format.';
  return '';
}

// Require an explicit offset and reject invalid dates rather than allowing Date.parse to roll them forward.
export function offsetDate(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,7})?)?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1, 4).map(Number);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  if (/^[+-]14:(?!00)/.test(match[7])) return null;
  const time = Date.parse(value); return Number.isFinite(time) ? time : null;
}
export function calendarValidation(draft: CreateMajorCalendarEdition, options: EventFeedOptions): string {
  if (!draft.name.trim() || draft.name.trim().length > 180) return 'Enter an edition name of 1–180 characters.';
  if (!draft.gameIds.length || draft.gameIds.length > 100 || draft.gameIds.some(id => !options.games.some(game => game.id === id))) return 'Select announced games from the catalogue.';
  if (offsetDate(draft.startsAt) === null) return 'Enter a valid start date and time with Z or an explicit offset, such as 2026-05-22T09:00:00-05:00.';
  for (const value of [draft.endsAt, draft.registrationOpensAt, draft.registrationClosesAt]) {
    if (value && offsetDate(value) === null) return 'Every date needs a valid time and explicit UTC offset.';
  }
  if (draft.endsAt && offsetDate(draft.endsAt)! < offsetDate(draft.startsAt)!) return 'The end must be on or after the start.';
  if (draft.registrationOpensAt && draft.registrationClosesAt && offsetDate(draft.registrationClosesAt)! < offsetDate(draft.registrationOpensAt)!) return 'Registration must close on or after it opens.';
  if (!draft.online && (!draft.state?.trim() || !draft.country?.trim())) return 'In-person editions require state/province and country.';
  if (draft.startggId != null && !integer(draft.startggId, 1, 2_147_483_647)) return 'Use a positive parent Start.gg tournament ID, or leave it blank.';
  return '';
}
