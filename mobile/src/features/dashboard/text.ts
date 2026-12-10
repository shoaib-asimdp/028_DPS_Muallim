import type { IconName } from '@/components/ui';
import { t, type StringKey } from '@/i18n';
import { formatDate, todayIso } from '@/utils/dates';

import type { Activity, DueCounts } from './types';

/** "2 overdue", or nothing when all is on time: attention is said in words, not colour. */
export function overdueText(overdue: number): string | undefined {
  return overdue > 0 ? t('dash.overdue', { count: overdue }) : undefined;
}

export function dueDetail(due: DueCounts): string | undefined {
  return overdueText(due.overdue);
}

const ACTIVITY: Record<string, Partial<Record<string, StringKey>>> = {
  progress_entry: {
    create: 'dash.act.lessonCreate',
    update: 'dash.act.lessonUpdate',
    void: 'dash.act.lessonVoid',
  },
  homework: {
    create: 'dash.act.homeworkCreate',
    update: 'dash.act.homeworkUpdate',
    void: 'dash.act.homeworkVoid',
  },
  mistake: {
    create: 'dash.act.mistakeCreate',
    update: 'dash.act.mistakeUpdate',
    check: 'dash.act.mistakeCheck',
    void: 'dash.act.mistakeVoid',
  },
  revision: {
    create: 'dash.act.revisionCreate',
    update: 'dash.act.revisionUpdate',
    reschedule: 'dash.act.revisionMove',
  },
  attendance_record: {
    create: 'dash.act.attendanceCreate',
    update: 'dash.act.attendanceUpdate',
  },
};

/** `14:05` today, or `9 Dec 2026, 14:05`, on this device's clock. */
export function whenText(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  const day = todayIso(at);
  return day === todayIso(now) ? time : `${formatDate(day)}, ${time}`;
}

/** Each kind of recent work's icon (MU-071). */
export function activityIcon(entityType: string): IconName {
  const icons: Record<string, IconName> = {
    progress_entry: 'lessons',
    homework: 'homework',
    mistake: 'mistakes',
    revision: 'revision',
    attendance_record: 'attendance',
  };
  return icons[entityType] ?? 'history';
}

/** One line of recent work: what happened, then who, how many and when. */
export function activityText(item: Activity, now?: Date): { title: string; subtitle: string } {
  const key = ACTIVITY[item.entity_type]?.[item.action] ?? 'dash.act.other';
  const many =
    item.count > 1
      ? item.entity_type === 'attendance_record'
        ? t('dash.act.students', { count: item.count })
        : t('dash.act.items', { count: item.count })
      : undefined;
  return {
    title: t(key),
    subtitle: [item.student_name, many, whenText(item.created_at, now)].filter(Boolean).join(' · '),
  };
}
