import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { useAuth } from '@/auth';

import type { Student, StudentChanges, StudentFilter, StudentInput, StudentPage } from './types';

export const PAGE_SIZE = 50;

export const studentKeys = {
  all: ['students'] as const,
  list: (filter: StudentFilter, q: string) => ['students', 'list', filter, q] as const,
  detail: (id: string) => ['students', 'detail', id] as const,
};

/** Students the server lets this user see, one page at a time (newest pages appended). */
export function useStudentList(filter: StudentFilter, q: string) {
  const { request } = useAuth();
  return useInfiniteQuery({
    queryKey: studentKeys.list(filter, q),
    // Keep showing the last results while a new search or filter loads (no flashing).
    placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({
        status: filter,
        limit: String(PAGE_SIZE),
        offset: String(pageParam),
      });
      if (q.trim()) {
        params.set('q', q.trim());
      }
      return request<StudentPage>('GET', `/students?${params.toString()}`, { signal });
    },
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
  });
}

export function flattenPages(data: InfiniteData<StudentPage> | undefined): {
  items: Student[];
  total: number;
} {
  const pages = data?.pages ?? [];
  return { items: pages.flatMap((page) => page.items), total: pages[0]?.total ?? 0 };
}

export function useStudent(id: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: studentKeys.detail(id),
    queryFn: ({ signal }) => request<Student>('GET', `/students/${id}`, { signal }),
  });
}

export function useCreateStudent() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StudentInput) => request<Student>('POST', '/students', { body: input }),
    onSuccess: (student) => {
      queryClient.setQueryData(studentKeys.detail(student.id), student);
      void queryClient.invalidateQueries({ queryKey: [...studentKeys.all, 'list'] });
    },
  });
}

export function useUpdateStudent(id: string) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: StudentChanges) =>
      request<Student>('PATCH', `/students/${id}`, { body: changes }),
    onSuccess: (student) => {
      queryClient.setQueryData(studentKeys.detail(student.id), student);
      void queryClient.invalidateQueries({ queryKey: [...studentKeys.all, 'list'] });
    },
  });
}
