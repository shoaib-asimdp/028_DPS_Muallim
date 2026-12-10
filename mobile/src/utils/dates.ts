import { t } from '@/i18n';

/** Calendar dates as the API sends them: `YYYY-MM-DD`, no time zone. */

// Month names come from the strings of the current language (MU-067).
const MONTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** Today on this device, as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** True for a real calendar date in YYYY-MM-DD form (2026-02-30 is not). */
export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** `2026-03-01` → `1 Mar 2026` (in the app's language, whatever the phone's locale). */
export function formatDate(iso: string): string {
  if (!isIsoDate(iso)) {
    return iso;
  }
  const [year, month, day] = iso.split('-').map(Number);
  return MONTH_NUMBERS.includes(month as never)
    ? `${day} ${t(`date.month.${month as (typeof MONTH_NUMBERS)[number]}`)} ${year}`
    : iso;
}

/** `2026-03-14` → `March 2026`. */
export function formatMonth(iso: string): string {
  const [year, month] = iso.split('-').map(Number);
  return MONTH_NUMBERS.includes(month as never)
    ? `${t(`date.monthLong.${month as (typeof MONTH_NUMBERS)[number]}`)} ${year}`
    : iso;
}

function utc(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** `2026-03-31` + 1 → `2026-04-01`. */
export function addDays(day: string, days: number): string {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}

/** The first day of the month `day` is in. */
export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** The first day of the month `months` away from `day`'s month. */
export function addMonths(day: string, months: number): string {
  const date = utc(monthStart(day));
  date.setUTCMonth(date.getUTCMonth() + months);
  return iso(date);
}

/** The last day of the month `day` is in. */
export function monthEnd(day: string): string {
  return addDays(addMonths(day, 1), -1);
}

/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(day: string): number {
  return (utc(day).getUTCDay() + 6) % 7;
}
