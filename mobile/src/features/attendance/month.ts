import { t } from '@/i18n';
import { addDays, monthEnd, monthStart, weekdayIndex } from '@/utils/dates';

import type { AttendanceStatus, AttendanceSummary } from './types';

/** Shown in the calendar next to the colour, so colour is never the only signal. */
export const STATUS_LETTER: Record<AttendanceStatus, string> = {
  present: 'P',
  absent: 'A',
  late: 'L',
  excused: 'E',
};

export const STATUS_TONE: Record<AttendanceStatus, 'success' | 'danger' | 'warning' | 'info'> = {
  present: 'success',
  absent: 'danger',
  late: 'warning',
  excused: 'info',
};

/** The month's days in weeks, Monday first; null pads the first and last week. */
export function monthGrid(month: string): (string | null)[][] {
  const first = monthStart(month);
  const last = monthEnd(month);
  const cells: (string | null)[] = Array.from({ length: weekdayIndex(first) }, () => null);
  for (let day = first; day <= last; day = addDays(day, 1)) {
    cells.push(day);
  }
  while (cells.length % 7) {
    cells.push(null);
  }
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** "Present 10 · Absent 1 · Late 2 · Excused 0". */
export function countsText({ present, absent, late, excused }: AttendanceSummary): string {
  return t('attendance.counts', { present, absent, late, excused });
}
