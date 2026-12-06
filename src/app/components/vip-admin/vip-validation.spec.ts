import { VipSource, VipSourceKind, VipWindow } from '../../services/vip-sources.models';
import { vipValidation } from './vip-validation';

describe('VIP source form contract validation', () => {
  const source = (overrides: Partial<VipSource> = {}): VipSource => ({
    key: 'weekly-fights', name: 'Weekly fights', kind: 'twitch', externalId: 'weekly_fights', timeZone: 'UTC',
    enabled: false, version: 0, windows: [], ...overrides
  });
  const window = (overrides: Partial<VipWindow> = {}): VipWindow => ({ dayOfWeek: 0, startsAt: '00:00', durationMinutes: 1, gameId: null, ...overrides });
  const invalid = (overrides: Partial<VipSource>) => expect(vipValidation(source(overrides))).not.toBe('');

  it('accepts version zero, false, no windows and both optional unknown-game forms', () => {
    expect(vipValidation(source())).toBe('');
    expect(vipValidation(source({ windows: [window(), window({ gameId: undefined })] }))).toBe('');
  });

  it('requires the canonical bounded key and a nonblank bounded name', () => {
    for (const key of ['', 'UPPER', 'has space', 'with_underscore', 'key\n', 'a'.repeat(81)]) invalid({ key });
    for (const name of ['', '   ', 'a'.repeat(201)]) invalid({ name });
    expect(vipValidation(source({ key: 'a'.repeat(80), name: 'a'.repeat(200) }))).toBe('');
  });

  it('accepts provider identities only in their canonical selected-provider form', () => {
    const examples: [VipSourceKind, string][] = [
      ['twitch', 'a_1'], ['twitch', 'a'.repeat(25)],
      ['youtube_channel', 'UC' + 'aB0_-'.repeat(4) + 'aB'], ['youtube_video', 'aB0_-aB0_-x']
    ];
    for (const [kind, externalId] of examples) expect(vipValidation(source({ kind, externalId }))).withContext(kind).toBe('');
    const rejected: [VipSourceKind, string][] = [
      ['twitch', 'UpperCase'], ['twitch', 'https://twitch.tv/channel'], ['twitch', 'a'.repeat(26)], ['twitch', 'channel\n'],
      ['youtube_channel', '@channel'], ['youtube_channel', 'uc' + 'a'.repeat(22)], ['youtube_channel', 'UC' + 'a'.repeat(21)],
      ['youtube_video', 'https://youtu.be/aB0_-aB0_-x'], ['youtube_video', 'a'.repeat(12)], ['youtube_video', 'a'.repeat(11) + '\n']
    ];
    for (const [kind, externalId] of rejected) invalid({ kind, externalId });
    invalid({ kind: 'unsupported' as VipSourceKind });
    invalid({ kind: 'toString' as VipSourceKind });
  });

  it('accepts UTC and recognized IANA time zones without changing local window times', () => {
    for (const timeZone of ['UTC', 'America/New_York', 'Asia/Tokyo', 'Etc/UTC']) {
      const draft = source({ timeZone, windows: [window({ startsAt: '19:30' })] });
      expect(vipValidation(draft)).withContext(timeZone).toBe('');
      expect(draft.windows[0].startsAt).toBe('19:30'); expect(draft.timeZone).toBe(timeZone);
    }
    for (const timeZone of ['', ' ', 'Not/A_Time_Zone', 'Eastern Standard Time']) invalid({ timeZone });
  });

  it('rejects numeric offsets before consulting browser-specific Intl time zone support', () => {
    const formatter = spyOn(Intl, 'DateTimeFormat').and.callThrough();
    for (const timeZone of ['+05:30', '-04:00', '+00:00', '-00:00', '+0530', '-04']) invalid({ timeZone });
    expect(formatter).not.toHaveBeenCalled();
  });

  it('rejects missing enabled state and versions outside the editable signed-integer range', () => {
    invalid({ enabled: undefined as unknown as boolean });
    for (const version of [-1, 0.5, NaN, Infinity, 2147483647]) invalid({ version });
    expect(vipValidation(source({ enabled: true, version: 2147483646 }))).toBe('');
  });

  it('limits weekly windows to 21 while allowing an empty list', () => {
    expect(vipValidation(source({ windows: Array.from({ length: 21 }, () => window()) }))).toBe('');
    invalid({ windows: Array.from({ length: 22 }, () => window()) });
    invalid({ windows: null as unknown as VipWindow[] });
  });

  it('requires Sunday-zero through Saturday-six and exact local HH:mm values', () => {
    expect(vipValidation(source({ windows: [window({ dayOfWeek: 0, startsAt: '00:00' }), window({ dayOfWeek: 6, startsAt: '23:59' })] }))).toBe('');
    for (const dayOfWeek of [-1, 7, 0.5, NaN]) invalid({ windows: [window({ dayOfWeek })] });
    for (const startsAt of ['0:00', '24:00', '23:60', '12:00:00', '12:00Z', '12:00\n', '']) invalid({ windows: [window({ startsAt })] });
  });

  it('requires whole-minute durations from one minute through one day', () => {
    expect(vipValidation(source({ windows: [window({ durationMinutes: 1440 })] }))).toBe('');
    for (const durationMinutes of [0, -1, 1441, 1.5, NaN, Infinity]) invalid({ windows: [window({ durationMinutes })] });
  });

  it('retains positive Junes game IDs for server validation and rejects invalid numeric IDs', () => {
    expect(vipValidation(source({ windows: [window({ gameId: 1 }), window({ gameId: 2147483647 })] }))).toBe('');
    for (const gameId of [0, -1, 1.5, 2147483648, NaN, Infinity]) invalid({ windows: [window({ gameId })] });
  });
});
