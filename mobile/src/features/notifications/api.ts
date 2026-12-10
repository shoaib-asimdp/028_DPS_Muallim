import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { useAuth } from '@/auth';

import type { AppNotification, NotificationPage } from './types';

export const notificationKeys = {
  all: ['notifications'] as const,
  list: () => ['notifications', 'list'] as const,
  unread: () => ['notifications', 'unread'] as const,
};

const PAGE_SIZE = 30;
/** How often the unread count is refreshed while the app is open. */
export const UNREAD_REFRESH_MS = 60_000;

export function useNotifications() {
  const { request } = useAuth();
  return useInfiniteQuery({
    queryKey: notificationKeys.list(),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      request<NotificationPage>('GET', `/notifications?limit=${PAGE_SIZE}&offset=${pageParam}`, {
        signal,
      }),
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
  });
}

export function flattenNotifications(data: InfiniteData<NotificationPage> | undefined) {
  return (data?.pages ?? []).flatMap((page) => page.items);
}

export function useUnreadCount(enabled = true) {
  const { request } = useAuth();
  return useQuery({
    queryKey: notificationKeys.unread(),
    enabled,
    refetchInterval: UNREAD_REFRESH_MS,
    queryFn: ({ signal }) =>
      request<{ count: number }>('GET', '/notifications/unread-count', { signal }),
    select: (data) => data.count,
  });
}

export function useMarkRead() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request<AppNotification>('POST', `/notifications/${id}/read`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllRead() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => request<{ updated: number }>('POST', '/notifications/read-all'),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}
