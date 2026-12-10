import { t, type StringKey } from '@/i18n';
import { addMonths, formatDate, monthEnd, monthStart, todayIso } from '@/utils/dates';

import type { ClassRow } from './types';

export type PeriodKey = 'thisMonth' | 'lastMonth' | 'last3Months';
export const PERIODS: PeriodKey[] = ['thisMonth', 'lastMonth', 'last3Months'];
export type Period = { from: string; to: string };

/** The dates a period covers, by this device's calendar. */
export function periodRange(key: PeriodKey, today: string = todayIso()): Period {
  switch (key) {
    case 'lastMonth': {
      const first = addMonths(today, -1);
      return { from: first, to: monthEnd(first) };
    }
    case 'last3Months':
      return { from: addMonths(today, -2), to: monthEnd(today) };
    default:
      return { from: monthStart(today), to: monthEnd(today) };
  }
}

export function periodText(period: Period): string {
  return `${formatDate(period.from)} ${'–'} ${formatDate(period.to)}`;
}

/** "67%", or a dash when nothing counted. */
export function percentText(value: number | null): string {
  return value === null ? '—' : `${value}%`;
}

export function ratingText(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)} / 5`;
}

/** Below these a row in the class report needs attention (percent). */
export const THRESHOLDS = { attendance: 80, homework: 60, revision: 60 } as const;

/** Why a student may be falling behind, in words; empty when all looks fine. */
export function attentionReasons(row: ClassRow): string[] {
  const reasons: StringKey[] = [];
  if (row.attendance_rate !== null && row.attendance_rate < THRESHOLDS.attendance) {
    reasons.push('report.reason.attendance');
  }
  if (row.homework_rate !== null && row.homework_rate < THRESHOLDS.homework) {
    reasons.push('report.reason.homework');
  }
  if (row.revision_rate !== null && row.revision_rate < THRESHOLDS.revision) {
    reasons.push('report.reason.revision');
  }
  if (row.lessons === 0 && row.status === 'active') {
    reasons.push('report.reason.lessons');
  }
  return reasons.map((key) => t(key));
}

/** One line of figures for the class table. */
export function rowSummary(row: ClassRow): string {
  return [
    t('report.row.lessons', { count: row.lessons }),
    row.average_rating === null
      ? null
      : t('report.row.rating', { value: row.average_rating.toFixed(1) }),
    t('report.row.attendance', { value: percentText(row.attendance_rate) }),
    t('report.row.homework', { value: percentText(row.homework_rate) }),
    t('report.row.revision', { value: percentText(row.revision_rate) }),
    row.mistakes_open ? t('report.row.mistakes', { count: row.mistakes_open }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
