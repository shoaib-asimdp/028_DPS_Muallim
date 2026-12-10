import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/auth';

import type { Period } from './period';
import type { ClassReport, StudentReport } from './types';

/** Every report; any saved change marks them stale (see queryClient). */
export const REPORT_KEY = ['report'] as const;

const query = (period: Period) => new URLSearchParams(period).toString();

export function useStudentReport(studentId: string | undefined, period: Period) {
  const { request } = useAuth();
  return useQuery({
    queryKey: [...REPORT_KEY, 'student', studentId, period.from, period.to],
    queryFn: ({ signal }) =>
      request<StudentReport>('GET', `/students/${studentId}/report?${query(period)}`, {
        signal,
      }),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
  });
}

export function useClassReport(period: Period) {
  const { request } = useAuth();
  return useQuery({
    queryKey: [...REPORT_KEY, 'class', period.from, period.to],
    queryFn: ({ signal }) =>
      request<ClassReport>('GET', `/reports/class?${query(period)}`, { signal }),
    placeholderData: keepPreviousData,
  });
}
