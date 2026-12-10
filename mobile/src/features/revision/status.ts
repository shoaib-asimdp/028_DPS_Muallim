import type { StatusTone } from '@/components/ui';
import { t } from '@/i18n';
import { formatDate } from '@/utils/dates';

import type { Revision } from './types';

/** Where a revision stands today: its result, or when it is due. */
export type RevisionState = 'overdue' | 'today' | 'upcoming' | 'done' | 'missed' | 'cancelled';

export function revisionState(
  item: Pick<Revision, 'status' | 'scheduled_for'>,
  today: string,
): RevisionState {
  if (item.status !== 'pending') {
    return item.status;
  }
  if (item.scheduled_for < today) {
    return 'overdue';
  }
  return item.scheduled_for === today ? 'today' : 'upcoming';
}

export const STATE_TONE: Record<RevisionState, StatusTone> = {
  overdue: 'danger',
  today: 'warning',
  upcoming: 'info',
  done: 'success',
  missed: 'danger',
  cancelled: 'neutral',
};

/** The state in words, e.g. "Done 12 Mar 2026" or "Overdue". */
export function stateLabel(
  item: Pick<Revision, 'status' | 'scheduled_for' | 'completed_on'>,
  today: string,
): string {
  const state = revisionState(item, today);
  if (state === 'done' && item.completed_on) {
    return t('revision.doneOn', { date: formatDate(item.completed_on) });
  }
  return t(`revision.state.${state}`);
}

/** Items grouped by their date, in the order given. */
export function groupByDate<T extends Pick<Revision, 'scheduled_for'>>(
  items: T[],
): { date: string; items: T[] }[] {
  const groups: { date: string; items: T[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.scheduled_for) {
      last.items.push(item);
    } else {
      groups.push({ date: item.scheduled_for, items: [item] });
    }
  }
  return groups;
}
