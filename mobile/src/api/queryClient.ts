import { MutationCache, QueryClient } from '@tanstack/react-query';

import { isApiError } from './errors';

/** Retry only what a retry can fix: network trouble and server errors, once. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (process.env.NODE_ENV === 'test') {
    return false;
  }
  if (isApiError(error) && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

/** Server-data cache (ARCHITECTURE A9). One per signed-in session; cleared on sign-out. */
export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    // Dashboards and reports sum up everything, so any saved change makes them stale.
    mutationCache: new MutationCache({
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: ['dashboard'] });
        void client.invalidateQueries({ queryKey: ['report'] });
      },
    }),
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000 },
      mutations: { retry: false },
    },
  });
  return client;
}
