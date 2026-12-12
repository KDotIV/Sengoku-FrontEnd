// Provider /api/admin/vip-sources replaces the complete versioned definition.
export type VipSourceKind = 'twitch' | 'youtube_channel' | 'youtube_video';
export interface VipWindow {
  dayOfWeek: number;
  startsAt: string;
  durationMinutes: number;
  /** Enabled Junes game identity; never a Twitch category ID. */
  gameId?: number | null;
}
export interface VipSource {
  key: string;
  name: string;
  kind: VipSourceKind;
  externalId: string;
  timeZone: string;
  enabled: boolean;
  windows: VipWindow[];
  /** Zero creates; subsequent edits use the last returned version. */
  version: number;
}
export type { GuideChannel as VipChannel } from './watch-guide.models';

export const validVipKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= 80 && !/[^a-z0-9-]/.test(value);
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** Guard full replacement data; missing false/zero values must never become defaults. */
export function validVipSource(value: unknown): value is VipSource {
  if (!record(value) || !validVipKey(value['key']) || typeof value['name'] !== 'string' ||
      value['name'].length < 1 || value['name'].length > 200 || typeof value['enabled'] !== 'boolean' ||
      !integer(value['version'], 0, 2147483647) || typeof value['timeZone'] !== 'string' || !value['timeZone'] ||
      typeof value['externalId'] !== 'string' || !Array.isArray(value['windows']) || value['windows'].length > 21) return false;
  const patterns: Record<VipSourceKind, RegExp> = {
    twitch: /^[a-z0-9_]{1,25}$/,
    youtube_channel: /^UC[A-Za-z0-9_-]{22}$/,
    youtube_video: /^[A-Za-z0-9_-]{11}$/
  };
  const kind = value['kind'];
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(patterns, kind) ||
      value['externalId'] !== value['externalId'].trim() || !patterns[kind as VipSourceKind].test(value['externalId'])) return false;
  return value['windows'].every(window => record(window) && integer(window['dayOfWeek'], 0, 6) &&
    typeof window['startsAt'] === 'string' && window['startsAt'].length === 5 && /^([01]\d|2[0-3]):[0-5]\d$/.test(window['startsAt']) &&
    integer(window['durationMinutes'], 1, 1440) &&
    (window['gameId'] == null || integer(window['gameId'], 1, 2147483647)));
}
