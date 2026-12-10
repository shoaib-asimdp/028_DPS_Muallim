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

import type { CorrectionInput, Mistake, MistakeFilter, MistakeInput, MistakePage } from './types';

export const MISTAKE_PAGE_SIZE = 30;

export const mistakeKeys = {
  student: (studentId: string) => ['mistakes', studentId] as const,
  list: (studentId: string, filter: MistakeFilter, limit: number) =>
    ['mistakes', studentId, 'list', filter, limit] as const,
  detail: (studentId: string, id: string) => ['mistakes', studentId, 'detail', id] as const,
};

/** A student's mistakes, most recently noticed first, one page at a time. */
export function useMistakeList(
  studentId: string | undefined,
  filter: MistakeFilter,
  limit = MISTAKE_PAGE_SIZE,
) {
  const { request } = useAuth();
  return useInfiniteQuery({
    queryKey: mistakeKeys.list(studentId ?? '', filter, limit),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(pageParam) });
      filter.statuses.forEach((status) => params.append('status', status));
      if (filter.includeVoided) {
        params.set('include_voided', 'true');
      }
      return request<MistakePage>('GET', `/students/${studentId}/mistakes?${params}`, { signal });
    },
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
  });
}

export function flattenMistakes(data: InfiniteData<MistakePage> | undefined) {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((page) => page.items), total: pages[0]?.total ?? 0 };
}

/** One mistake with its correction history. */
export function useMistake(studentId: string, id: string, enabled = true) {
  const { request } = useAuth();
  return useQuery({
    queryKey: mistakeKeys.detail(studentId, id),
    enabled,
    queryFn: ({ signal }) =>
      request<Mistake>('GET', `/students/${studentId}/mistakes/${id}`, { signal }),
  });
}

function useMistakeMutation<V>(
  studentId: string,
  run: (request: ReturnType<typeof useAuth>['request'], value: V) => Promise<Mistake>,
) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(request, value),
    onSuccess: (item) => {
      queryClient.setQueryData(mistakeKeys.detail(studentId, item.id), item);
      void queryClient.invalidateQueries({ queryKey: mistakeKeys.student(studentId) });
      void queryClient.invalidateQueries({ queryKey: historyKey('mistake', item.id) });
    },
  });
}

export function useRecordMistake(studentId: string) {
  return useMistakeMutation<MistakeInput>(studentId, (request, input) =>
    request<Mistake>('POST', `/students/${studentId}/mistakes`, { body: input }),
  );
}

export function useUpdateMistake(studentId: string, id: string) {
  return useMistakeMutation<Partial<MistakeInput>>(studentId, (request, changes) =>
    request<Mistake>('PATCH', `/students/${studentId}/mistakes/${id}`, { body: changes }),
  );
}

export function useAddCheck(studentId: string, id: string) {
  return useMistakeMutation<CorrectionInput>(studentId, (request, input) =>
    request<Mistake>('POST', `/students/${studentId}/mistakes/${id}/corrections`, {
      body: input,
    }),
  );
}

export function useVoidMistake(studentId: string, id: string) {
  return useMistakeMutation<string>(studentId, (request, reason) =>
    request<Mistake>('POST', `/students/${studentId}/mistakes/${id}/void`, { body: { reason } }),
  );
}
