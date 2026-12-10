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
  Homework,
  HomeworkDue,
  HomeworkFilter,
  HomeworkInput,
  HomeworkPage,
  ReviewInput,
} from './types';

export const HOMEWORK_PAGE_SIZE = 30;

export const homeworkKeys = {
  all: ['homework'] as const,
  student: (studentId: string) => ['homework', studentId] as const,
  list: (studentId: string, filter: HomeworkFilter, limit: number) =>
    ['homework', studentId, 'list', filter, limit] as const,
  detail: (studentId: string, id: string) => ['homework', studentId, 'detail', id] as const,
  due: (on: string) => ['homework', 'due', on] as const,
};

/** A student's homework, latest due date first, one page at a time. */
export function useHomeworkList(
  studentId: string | undefined,
  filter: HomeworkFilter,
  limit = HOMEWORK_PAGE_SIZE,
) {
  const { request } = useAuth();
  return useInfiniteQuery({
    queryKey: homeworkKeys.list(studentId ?? '', filter, limit),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(pageParam) });
      filter.statuses.forEach((status) => params.append('status', status));
      if (filter.includeVoided) {
        params.set('include_voided', 'true');
      }
      return request<HomeworkPage>('GET', `/students/${studentId}/homework?${params}`, {
        signal,
      });
    },
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
  });
}

export function flattenHomework(data: InfiniteData<HomeworkPage> | undefined) {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((page) => page.items), total: pages[0]?.total ?? 0 };
}

export function useHomework(studentId: string, id: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: homeworkKeys.detail(studentId, id),
    queryFn: ({ signal }) =>
      request<Homework>('GET', `/students/${studentId}/homework/${id}`, { signal }),
  });
}

/** Unreviewed homework due by `on` across the class (Muallim). */
export function useHomeworkDue(on: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: homeworkKeys.due(on),
    queryFn: ({ signal }) => request<HomeworkDue[]>('GET', `/homework/due?on=${on}`, { signal }),
  });
}

function useHomeworkMutation<V>(
  studentId: string,
  run: (request: ReturnType<typeof useAuth>['request'], value: V) => Promise<Homework>,
) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(request, value),
    onSuccess: (item) => {
      queryClient.setQueryData(homeworkKeys.detail(studentId, item.id), item);
      void queryClient.invalidateQueries({ queryKey: homeworkKeys.student(studentId) });
      void queryClient.invalidateQueries({ queryKey: ['homework', 'due'] });
      void queryClient.invalidateQueries({ queryKey: historyKey('homework', item.id) });
    },
  });
}

export function useAssignHomework(studentId: string) {
  return useHomeworkMutation<HomeworkInput>(studentId, (request, input) =>
    request<Homework>('POST', `/students/${studentId}/homework`, { body: input }),
  );
}

export function useUpdateHomework(studentId: string, id: string) {
  return useHomeworkMutation<Partial<HomeworkInput> | ReviewInput>(studentId, (request, changes) =>
    request<Homework>('PATCH', `/students/${studentId}/homework/${id}`, { body: changes }),
  );
}

export function useVoidHomework(studentId: string, id: string) {
  return useHomeworkMutation<string>(studentId, (request, reason) =>
    request<Homework>('POST', `/students/${studentId}/homework/${id}/void`, {
      body: { reason },
    }),
  );
}

/** A parent marks homework as seen (MU-065); the first time is kept. */
export function useMarkSeen(studentId: string) {
  return useHomeworkMutation<string>(studentId, (request, id) =>
    request<Homework>('POST', `/students/${studentId}/homework/${id}/seen`),
  );
}

/** The same homework for several students; all are assigned or none are. */
export function useAssignToMany() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: HomeworkInput & { student_ids: string[] }) =>
      request<{ items: Homework[] }>('POST', '/homework', { body }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: homeworkKeys.all }),
  });
}
