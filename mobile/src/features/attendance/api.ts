import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { monthEnd, monthStart } from '@/utils/dates';

import type { AttendanceMark, ClassAttendance, StudentAttendance } from './types';

export const attendanceKeys = {
  all: ['attendance'] as const,
  day: (date: string) => ['attendance', 'day', date] as const,
  students: ['attendance', 'student'] as const,
  month: (studentId: string, month: string) => ['attendance', 'student', studentId, month] as const,
};

/** The whole class for one day, unmarked students included (Muallim). */
export function useClassAttendance(date: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: attendanceKeys.day(date),
    queryFn: ({ signal }) =>
      request<ClassAttendance>('GET', `/attendance?date=${date}`, { signal }),
  });
}

/** Save a day's marks; all are saved together or none are. */
export function useMarkAttendance(date: string) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (records: AttendanceMark[]) =>
      request<ClassAttendance>('PUT', `/attendance?date=${date}`, { body: { records } }),
    onSuccess: (saved) => {
      queryClient.setQueryData(attendanceKeys.day(date), saved);
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.students });
    },
  });
}

/** One student's attendance for the month containing `month`. */
export function useStudentAttendance(studentId: string | undefined, month: string) {
  const { request } = useAuth();
  const from = monthStart(month);
  return useQuery({
    queryKey: attendanceKeys.month(studentId ?? '', from),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      request<StudentAttendance>(
        'GET',
        `/students/${studentId}/attendance?from=${from}&to=${monthEnd(from)}`,
        { signal },
      ),
  });
}
