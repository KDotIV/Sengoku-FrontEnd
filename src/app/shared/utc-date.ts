/** Use only for API fields documented as UTC. Keep wire values intact until display. */
export function parseUtcDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const timestamp = value.trim();
  // Database DateTimes can omit an offset. Never append Z twice or round-trip
  // through a locale string, which discards the original offset.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(timestamp)) return null;
  const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(timestamp) ? timestamp : `${timestamp}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}
