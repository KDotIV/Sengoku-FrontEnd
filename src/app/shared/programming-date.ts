const hour = 3_600_000;
export const eastern = 'America/New_York';
const easternParts = new Intl.DateTimeFormat('en-US', {
  timeZone: eastern, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23'
});

// A calendar date encoded as UTC for date arithmetic only.
export function easternDate(at: number) {
  const parts = Object.fromEntries(easternParts.formatToParts(at).map(p => [p.type, Number(p.value)]));
  return Date.UTC(parts['year'], parts['month'] - 1, parts['day']);
}

export function easternMidnight(day: number) {
  // Sample just after Eastern midnight, before either 02:00 DST change.
  const sample = day + 5 * hour;
  const localHour = easternParts.formatToParts(sample).find(part => part.type === 'hour')!;
  return sample - Number(localHour.value) * hour;
}
