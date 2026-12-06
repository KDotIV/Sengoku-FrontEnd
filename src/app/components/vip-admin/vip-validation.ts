import { VipSource, validVipKey } from '../../services/vip-sources.models';

export function vipValidation(source: VipSource): string {
  if (!validVipKey(source.key)) return 'Use a source key of 1–80 lowercase letters, digits or hyphens.';
  if (!source.name.trim() || source.name.length > 200) return 'Enter a name of 1–200 characters.';
  const identities = { twitch: /^[a-z0-9_]{1,25}$/, youtube_channel: /^UC[A-Za-z0-9_-]{22}$/, youtube_video: /^[A-Za-z0-9_-]{11}$/ };
  if (!Object.prototype.hasOwnProperty.call(identities, source.kind) || source.externalId !== source.externalId.trim() || !identities[source.kind].test(source.externalId)) return 'Enter a canonical Twitch login, YouTube channel ID or video ID for the selected provider, without a URL.';
  if (!source.timeZone.trim() || /^[+-]/.test(source.timeZone)) return 'Enter UTC or an IANA time zone, such as America/New_York.';
  try { new Intl.DateTimeFormat('en', { timeZone: source.timeZone }).format(); }
  catch { return 'Enter a valid IANA time zone, such as America/New_York.'; }
  if (typeof source.enabled !== 'boolean') return 'Choose whether this source is enabled.';
  if (!Number.isSafeInteger(source.version) || source.version < 0 || source.version >= 2147483647) return 'This source version cannot be saved. Reload the registry.';
  if (!Array.isArray(source.windows) || source.windows.length > 21) return 'Use at most 21 weekly windows.';
  for (const window of source.windows) {
    if (!Number.isInteger(window.dayOfWeek) || window.dayOfWeek < 0 || window.dayOfWeek > 6) return 'Select a day for every weekly window.';
    if (window.startsAt.length !== 5 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(window.startsAt)) return 'Use a local start time in HH:mm for every window.';
    if (!Number.isInteger(window.durationMinutes) || window.durationMinutes < 1 || window.durationMinutes > 1440) return 'Use a whole duration of 1–1440 minutes for every window.';
    if (window.gameId != null && (!Number.isSafeInteger(window.gameId) || window.gameId <= 0 || window.gameId > 2147483647)) return 'Select an enabled Junes game or Unknown game.';
  }
  return '';
}
