import { formatDate } from '@angular/common';
import { inject, LOCALE_ID, Pipe, PipeTransform } from '@angular/core';

/** Database calendar dates are not instants. Keep the literal date, never convert its offset. */
export function dateOnly(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)) return null;
  const day = value.slice(0, 10);
  if (day.startsWith('0001-') || day.startsWith('0000-')) return null; // Legacy missing-date sentinel.
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day ? day : null;
}

@Pipe({ name: 'calendarDate', standalone: true })
export class CalendarDatePipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);
  transform(value: string | null | undefined): string {
    const day = dateOnly(value);
    return day ? formatDate(`${day}T00:00:00Z`, 'mediumDate', this.locale, 'UTC') : 'To be announced';
  }
}
