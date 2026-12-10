/** Report data shared by the report tests (MU-044, MU-045, MU-066). */
import { periodRange } from '@/features/reports/period';
import type { ClassRow, StudentReport } from '@/features/reports/types';

export const AISHA = '11111111-1111-4111-8111-111111111111';
export const BILAL = '22222222-2222-4222-8222-222222222222';
export const thisMonth = periodRange('thisMonth');
export const lastMonth = periodRange('lastMonth');

export function row(id: string, name: string, overrides: Partial<ClassRow> = {}): ClassRow {
  return {
    student_id: id,
    full_name: name,
    status: 'active',
    lessons: 12,
    average_rating: 4.25,
    homework_rate: 80,
    homework_reviewed: 5,
    mistakes_open: 0,
    attendance_rate: 95,
    attendance_marked: 20,
    revision_rate: 75,
    revision_counted: 4,
    ...overrides,
  };
}

export const classReport = {
  date_from: thisMonth.from,
  date_to: thisMonth.to,
  students: [
    row(AISHA, 'Aisha Khan', { mistakes_open: 2 }),
    row(BILAL, 'Bilal Ahmed', { attendance_rate: 60, homework_rate: 40 }),
  ],
};

export const studentReport: StudentReport = {
  student_id: AISHA,
  full_name: 'Aisha Khan',
  date_from: thisMonth.from,
  date_to: thisMonth.to,
  lessons: {
    total: 4,
    average_rating: 3.3,
    completed: 2,
    partial: 1,
    repeat: 1,
    by_type: [
      { lesson_type: 'sabaq', count: 2, average_rating: 4 },
      { lesson_type: 'manzil', count: 2, average_rating: null },
    ],
    by_subject: [
      { subject: { id: 's', name: 'Hifz', kind: 'hifz' }, count: 4, average_rating: 3.3 },
    ],
  },
  homework: { completed: 2, incomplete: 1, excused: 1, assigned: 1, completion_rate: 67 },
  mistakes: { noticed: 2, noticed_major: 1, corrected: 1, still_open: 1 },
  attendance: { present: 1, late: 1, absent: 1, excused: 1, marked: 4, rate: 50 },
  revision: { done: 1, missed: 1, cancelled: 0, pending: 1, moved: 1, completion_rate: 50 },
};
