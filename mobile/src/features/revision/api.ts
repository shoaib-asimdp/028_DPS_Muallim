import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { historyKey } from '@/features/history/History';

import type {
  RescheduleInput,
  ResultInput,
  Revision,
  RevisionDue,
  RevisionFilter,
  RevisionInput,
  RevisionPage,
} from './types';

export const REVISION_PAGE_SIZE = 30;

export const revisionKeys = {
  student: (studentId: string) => ['revision', studentId] as const,
  list: (studentId: string, filter: RevisionFilter, limit: number) =>
    ['revision', studentId, 'list', filter, limit] as const,
  detail: (studentId: string, id: string) => ['revision', studentId, 'detail', id] as const,
  due: (on: string) => ['revision', 'due', on] as const,
};

/** A student's revision by date, one page at a time. */
export function useRevisionList(
  studentId: string | undefined,
  filter: RevisionFilter,
  limit = REVISION_PAGE_SIZE,
) {
  const { request } = useAuth();
  return useInfiniteQuery({
    queryKey: revisionKeys.list(studentId ?? '', filter, limit),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(pageParam) });
      filter.statuses.forEach((status) => params.append('status', status));
      if (filter.newestFirst) params.set('newest_first', 'true');
      if (filter.from) params.set('from', filter.from);
      if (filter.to) params.set('to', filter.to);
      return request<RevisionPage>('GET', `/students/${studentId}/revisions?${params}`, {
        signal,
      });
    },
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
  });
}

export function flattenRevision(data: InfiniteData<RevisionPage> | undefined) {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((page) => page.items), total: pages[0]?.total ?? 0 };
}

export function useRevision(studentId: string, id: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: revisionKeys.detail(studentId, id),
    queryFn: ({ signal }) =>
      request<Revision>('GET', `/students/${studentId}/revisions/${id}`, { signal }),
  });
}

/** Pending revision scheduled up to `on`, across the class (Muallim). */
export function useRevisionDue(on: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: revisionKeys.due(on),
    queryFn: ({ signal }) => request<RevisionDue[]>('GET', `/revisions/due?on=${on}`, { signal }),
  });
}

function useRevisionMutation<V, R>(
  studentId: string,
  run: (request: ReturnType<typeof useAuth>['request'], value: V) => Promise<R>,
  changed: (result: R) => Revision[],
  /** Other items whose history the change adds to. */
  alsoChanged: string[] = [],
) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(request, value),
    onSuccess: (result) => {
      for (const item of changed(result)) {
        queryClient.setQueryData(revisionKeys.detail(studentId, item.id), item);
        void queryClient.invalidateQueries({ queryKey: historyKey('revision', item.id) });
      }
      for (const id of alsoChanged) {
        void queryClient.invalidateQueries({ queryKey: historyKey('revision', id) });
      }
      void queryClient.invalidateQueries({ queryKey: revisionKeys.student(studentId) });
      void queryClient.invalidateQueries({ queryKey: ['revision', 'due'] });
    },
  });
}

export function useScheduleRevision(studentId: string) {
  return useRevisionMutation(
    studentId,
    (request, items: RevisionInput[]) =>
      request<{ items: Revision[] }>('POST', `/students/${studentId}/revisions`, {
        body: { items },
      }),
    (result) => result.items,
  );
}

export function useUpdateRevision(studentId: string, id: string) {
  return useRevisionMutation(
    studentId,
    (request, changes: Partial<RevisionInput> | ResultInput) =>
      request<Revision>('PATCH', `/students/${studentId}/revisions/${id}`, { body: changes }),
    (item) => [item],
  );
}

/** Returns the new item; the original (now missed or cancelled) is refetched with the list. */
export function useRescheduleRevision(studentId: string, id: string) {
  return useRevisionMutation(
    studentId,
    (request, input: RescheduleInput) =>
      request<Revision>('POST', `/students/${studentId}/revisions/${id}/reschedule`, {
        body: input,
      }),
    (item) => [item],
    [id],
  );
}
