import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { withOfflineCopy } from '@/features/offline/copy';

import type {
  AuditEntry,
  ProgressEntry,
  ProgressFilter,
  ProgressInput,
  ProgressPage,
  SubjectProgress,
  Surah,
} from './types';

export const PROGRESS_PAGE_SIZE = 30;

export const progressKeys = {
  all: ['progress'] as const,
  student: (studentId: string) => ['progress', studentId] as const,
  list: (studentId: string, filter: ProgressFilter, limit: number) =>
    ['progress', studentId, 'list', filter, limit] as const,
  detail: (studentId: string, entryId: string) =>
    ['progress', studentId, 'detail', entryId] as const,
  summary: (studentId: string) => ['progress', studentId, 'summary'] as const,
  history: (entryId: string) => ['audit', 'progress_entry', entryId] as const,
};

/** The 114 surahs never change: fetched once per session. */
export function useSurahs() {
  const { request, user } = useAuth();
  return useQuery({
    queryKey: ['quran', 'surahs'],
    // Kept on the phone for lessons recorded without a connection (MU-064).
    queryFn: ({ signal }) =>
      withOfflineCopy(user?.id, 'surahs', () =>
        request<Surah[]>('GET', '/quran/surahs', { signal }),
      ),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** A student's lessons, newest first, one page at a time. */
export function useProgressList(
  studentId: string | undefined,
  filter: ProgressFilter,
  limit = PROGRESS_PAGE_SIZE,
) {
  const { request } = useAuth();
  return useInfiniteQuery({
    queryKey: progressKeys.list(studentId ?? '', filter, limit),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(pageParam) });
      if (filter.subjectId) {
        params.set('subject_id', filter.subjectId);
      }
      if (filter.includeVoided) {
        params.set('include_voided', 'true');
      }
      return request<ProgressPage>('GET', `/students/${studentId}/progress?${params}`, { signal });
    },
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
  });
}

export function flattenProgress(data: InfiniteData<ProgressPage> | undefined) {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((page) => page.items), total: pages[0]?.total ?? 0 };
}

export function useProgressEntry(studentId: string, entryId: string, enabled = true) {
  const { request } = useAuth();
  return useQuery({
    queryKey: progressKeys.detail(studentId, entryId),
    enabled,
    queryFn: ({ signal }) =>
      request<ProgressEntry>('GET', `/students/${studentId}/progress/${entryId}`, { signal }),
  });
}

export function useProgressSummary(studentId: string | undefined) {
  const { request } = useAuth();
  return useQuery({
    queryKey: progressKeys.summary(studentId ?? ''),
    enabled: Boolean(studentId),
    queryFn: ({ signal }) =>
      request<SubjectProgress[]>('GET', `/students/${studentId}/progress/summary`, { signal }),
  });
}

export function useEntryHistory(entryId: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: progressKeys.history(entryId),
    queryFn: ({ signal }) =>
      request<AuditEntry[]>('GET', `/audit-logs?entity_type=progress_entry&entity_id=${entryId}`, {
        signal,
      }),
  });
}

function useProgressMutation<V>(
  studentId: string,
  run: (request: ReturnType<typeof useAuth>['request'], value: V) => Promise<ProgressEntry>,
) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(request, value),
    onSuccess: (entry) => {
      queryClient.setQueryData(progressKeys.detail(studentId, entry.id), entry);
      void queryClient.invalidateQueries({ queryKey: progressKeys.student(studentId) });
      void queryClient.invalidateQueries({ queryKey: progressKeys.history(entry.id) });
    },
  });
}

export function useRecordProgress(studentId: string) {
  return useProgressMutation<ProgressInput>(studentId, (request, input) =>
    request<ProgressEntry>('POST', `/students/${studentId}/progress`, { body: input }),
  );
}

export function useUpdateProgress(studentId: string, entryId: string) {
  return useProgressMutation<Partial<ProgressInput>>(studentId, (request, changes) =>
    request<ProgressEntry>('PATCH', `/students/${studentId}/progress/${entryId}`, {
      body: changes,
    }),
  );
}

export function useVoidProgress(studentId: string, entryId: string) {
  return useProgressMutation<string>(studentId, (request, reason) =>
    request<ProgressEntry>('POST', `/students/${studentId}/progress/${entryId}/void`, {
      body: { reason },
    }),
  );
}
