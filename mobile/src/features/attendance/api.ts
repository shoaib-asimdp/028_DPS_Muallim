import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { withOfflineCopy } from '@/features/offline/copy';
import { monthEnd, monthStart } from '@/utils/dates';

import type { AttendanceMark, ClassAttendance, ClassRow, StudentAttendance } from './types';

export const attendanceKeys = {
  all: ['attendance'] as const,
  day: (date: string) => ['attendance', 'day', date] as const,
  students: ['attendance', 'student'] as const,
  month: (studentId: string, month: string) => ['attendance', 'student', studentId, month] as const,
};

/**
 * The whole class for one day, unmarked students included (Muallim). Without a connection
 * the class list saved on the phone is used, unmarked, and `offline` is set (MU-064).
 */
export function useClassAttendance(date: string) {
  const { request, user } = useAuth();
  return useQuery({
    queryKey: attendanceKeys.day(date),
    queryFn: ({ signal }) =>
      withOfflineCopy<ClassAttendance, ClassRow[]>(
        user?.id,
        'class-list',
        () => request<ClassAttendance>('GET', `/attendance?date=${date}`, { signal }),
        {
          save: (day) => day.students.map((row) => ({ ...row, status: null, remarks: null })),
          restore: (students) => ({ date, students, offline: true }),
        },
      ),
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
