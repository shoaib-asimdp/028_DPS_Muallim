import type { StatusTone } from '@/components/ui';
import { t } from '@/i18n';
import { formatDate } from '@/utils/dates';

import type { Homework } from './types';

export type DueState = 'overdue' | 'today' | 'upcoming' | 'reviewed';

/** Where homework stands on `today` (YYYY-MM-DD). */
export function dueState(item: Pick<Homework, 'status' | 'due_on'>, today: string): DueState {
  if (item.status !== 'assigned') {
    return 'reviewed';
  }
  if (item.due_on < today) {
    return 'overdue';
  }
  return item.due_on === today ? 'today' : 'upcoming';
}

/** Always words, so colour is never the only signal. */
export function dueText(item: Homework, today: string): string {
  switch (dueState(item, today)) {
    case 'overdue':
      return t('homework.overdue', { date: formatDate(item.due_on) });
    case 'today':
      return t('homework.dueToday');
    case 'upcoming':
      return t('homework.dueOn', { date: formatDate(item.due_on) });
    default:
      return t(`homework.status.${item.status}`);
  }
}

export function dueTone(item: Homework, today: string): StatusTone {
  switch (dueState(item, today)) {
    case 'overdue':
      return 'danger';
    case 'today':
      return 'warning';
    case 'upcoming':
      return 'info';
    default:
      return item.status === 'completed'
        ? 'success'
        : item.status === 'incomplete'
          ? 'warning'
          : 'neutral';
  }
}

/** To-do homework, the earliest due first. */
export function byDueDate<T extends Pick<Homework, 'due_on' | 'created_at'>>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => a.due_on.localeCompare(b.due_on) || a.created_at.localeCompare(b.created_at),
  );
}
