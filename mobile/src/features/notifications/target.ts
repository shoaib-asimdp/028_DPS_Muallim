import type { Href } from 'expo-router';

import type { AppNotification } from './types';

type Reader = 'parent' | 'student';

const PARENT: Partial<Record<AppNotification['type'], Href>> = {
  progress_recorded: '/parent/progress',
  homework_assigned: '/parent/homework',
  homework_reviewed: '/parent/homework',
  mistake_recorded: '/parent/mistakes',
  mistake_corrected: '/parent/mistakes',
  absence_recorded: '/parent/attendance',
  revision_due: '/parent/revision',
  meeting_invitation: '/parent',
};

const STUDENT: Partial<Record<AppNotification['type'], Href>> = {
  progress_recorded: '/student/lessons',
  homework_assigned: '/student/homework',
  homework_reviewed: '/student/homework',
  mistake_recorded: '/student/mistakes',
  mistake_corrected: '/student/mistakes',
  revision_due: '/student/revision',
  meeting_invitation: '/student',
};

/** The screen a notification opens, or null when there is none for this reader. */
export function notificationTarget(
  reader: Reader,
  item: Pick<AppNotification, 'type'>,
): Href | null {
  return (reader === 'parent' ? PARENT : STUDENT)[item.type] ?? null;
}

/** The tab badge: nothing for 0, the count up to 99, then "99+". */
export function badgeText(count: number | undefined): string | undefined {
  if (!count || count < 1) return undefined;
  return count > 99 ? '99+' : String(count);
}
