import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { studentKeys } from '@/features/students/api';

import type {
  AccountState,
  LinkedParent,
  Parent,
  ParentChanges,
  ParentCreated,
  ParentFilter,
  ParentInput,
  ParentPage,
  Relationship,
  StudentLoginCreated,
  TemporaryPassword,
} from './types';

export const PARENT_PAGE_SIZE = 50;

export const parentKeys = {
  all: ['parents'] as const,
  list: (filter: ParentFilter, q: string) => ['parents', 'list', filter, q] as const,
  detail: (id: string) => ['parents', 'detail', id] as const,
  ofStudent: (studentId: string) => ['students', 'parents', studentId] as const,
};

/** Accounts and links touch both parents and students: refresh both. */
function refreshPeople(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: parentKeys.all });
  void queryClient.invalidateQueries({ queryKey: studentKeys.all });
}

export function useParentList(filter: ParentFilter, q: string) {
  const { request } = useAuth();
  return useInfiniteQuery({
    queryKey: parentKeys.list(filter, q),
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({
        limit: String(PARENT_PAGE_SIZE),
        offset: String(pageParam),
      });
      if (filter !== 'all') {
        params.set('active', String(filter === 'active'));
      }
      if (q.trim()) {
        params.set('q', q.trim());
      }
      return request<ParentPage>('GET', `/parents?${params.toString()}`, { signal });
    },
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
  });
}

export function flattenParents(data: InfiniteData<ParentPage> | undefined) {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((page) => page.items), total: pages[0]?.total ?? 0 };
}

export function useParent(id: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: parentKeys.detail(id),
    queryFn: ({ signal }) => request<Parent>('GET', `/parents/${id}`, { signal }),
  });
}

export function useCreateParent() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ParentInput) => request<ParentCreated>('POST', '/parents', { body: input }),
    onSuccess: ({ parent }) => {
      queryClient.setQueryData(parentKeys.detail(parent.id), parent);
      void queryClient.invalidateQueries({ queryKey: [...parentKeys.all, 'list'] });
    },
  });
}

export function useUpdateParent(id: string) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: ParentChanges) =>
      request<Parent>('PATCH', `/parents/${id}`, { body: changes }),
    onSuccess: (parent) => {
      queryClient.setQueryData(parentKeys.detail(parent.id), parent);
      refreshPeople(queryClient);
    },
  });
}

/** New temporary password for a parent or student account; their sessions end. */
export function useResetPassword() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      request<TemporaryPassword>('POST', `/users/${userId}/reset-password`),
    onSuccess: () => refreshPeople(queryClient),
  });
}

/** Switch an account off (sign-in refused, sessions end) or back on. */
export function useSetAccountActive() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      request<AccountState>('PATCH', `/users/${userId}`, { body: { is_active: active } }),
    onSuccess: () => refreshPeople(queryClient),
  });
}

export function useStudentParents(studentId: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: parentKeys.ofStudent(studentId),
    queryFn: ({ signal }) =>
      request<LinkedParent[]>('GET', `/students/${studentId}/parents`, { signal }),
  });
}

export function useLinkParent(studentId: string) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (link: { parent_id: string; relationship: Relationship }) =>
      request<LinkedParent>('POST', `/students/${studentId}/parents`, { body: link }),
    onSuccess: () => refreshPeople(queryClient),
  });
}

export function useUnlinkParent(studentId: string) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (parentId: string) =>
      request<void>('DELETE', `/students/${studentId}/parents/${parentId}`),
    onSuccess: () => refreshPeople(queryClient),
  });
}

export function useCreateStudentLogin(studentId: string) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (loginId: string) =>
      request<StudentLoginCreated>('POST', `/students/${studentId}/login`, {
        body: { login_id: loginId },
      }),
    onSuccess: () => refreshPeople(queryClient),
  });
}
