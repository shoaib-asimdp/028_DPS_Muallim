import { isApiError } from '@/api';
import type { AttendanceMark } from '@/features/attendance/types';
import type { BulkEntry } from '@/features/today/lessons';

import { isConnectionProblem } from './copy';

/** A Today save made without a connection, waiting to be sent (MU-064). */
export type OutboxItem = {
  id: string;
  createdAt: string;
  date: string;
  /** Set when the server refused it; the item then waits for the Muallim to discard it. */
  error?: string;
} & ({ kind: 'attendance'; records: AttendanceMark[] } | { kind: 'lessons'; entries: BulkEntry[] });

export type NewOutboxItem =
  | { kind: 'attendance'; date: string; records: AttendanceMark[] }
  | { kind: 'lessons'; date: string; entries: BulkEntry[] };

/** Add a save. A day's attendance replaces an unsent earlier save of that day's attendance. */
export function addItem(
  items: OutboxItem[],
  item: NewOutboxItem,
  id: string,
  now: Date,
): OutboxItem[] {
  const rest =
    item.kind === 'attendance'
      ? items.filter((old) => !(old.kind === 'attendance' && old.date === item.date))
      : items;
  return [...rest, { ...item, id, createdAt: now.toISOString() } as OutboxItem];
}

/** Unsent attendance marks for a date, to show on top of what the server last said. */
export function pendingMarks(items: OutboxItem[], date: string): AttendanceMark[] {
  const item = items.find((entry) => entry.kind === 'attendance' && entry.date === date);
  return item?.kind === 'attendance' ? item.records : [];
}

/** What to do with an item after trying to send it. */
export type SendOutcome = 'sent' | 'stop' | 'refused';

export function outcomeOf(error: unknown): Exclude<SendOutcome, 'sent'> {
  if (!isApiError(error) || isConnectionProblem(error)) {
    return 'stop';
  }
  // Signed out, or a server fault: keep the save and try again later. Anything else (a
  // student who has left, a check that failed) will not succeed by sending it again.
  if (error.kind !== 'http' || error.status === 401 || error.status >= 500) {
    return 'stop';
  }
  return 'refused';
}

/** The server's reason, with the first detail when it names one. */
export function refusalText(error: unknown): string {
  if (!isApiError(error)) {
    return String(error);
  }
  const detail = error.details[0]?.issue;
  return detail && detail !== error.message ? `${error.message} ${detail}` : error.message;
}
