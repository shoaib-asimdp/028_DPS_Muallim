import { isApiError } from '@/api';
import { readOffline, writeOffline } from '@/services/offlineStorage';

/** No answer from the server (offline, timeout), as opposed to an answer saying no. */
export function isConnectionProblem(error: unknown): boolean {
  return isApiError(error) && (error.kind === 'network' || error.kind === 'timeout');
}

/**
 * Load from the server and keep a copy on the phone; without a connection, answer from the
 * copy (MU-064). Errors the server sends, and a missing copy, are thrown as before.
 */
export async function withOfflineCopy<T, C = T>(
  userId: string | undefined,
  name: string,
  load: () => Promise<T>,
  copy: { save: (value: T) => C; restore: (stored: C) => T } = {
    save: (value) => value as unknown as C,
    restore: (stored) => stored as unknown as T,
  },
): Promise<T> {
  try {
    const value = await load();
    if (userId) {
      void writeOffline(userId, name, copy.save(value)).catch(() => undefined);
    }
    return value;
  } catch (error) {
    if (userId && isConnectionProblem(error)) {
      const stored = await readOffline<C>(userId, name);
      if (stored !== null) {
        return copy.restore(stored);
      }
    }
    throw error;
  }
}
