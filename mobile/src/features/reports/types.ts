import type { AttendanceSummary } from '@/features/attendance/types';
import type { LessonType, SubjectRef } from '@/features/progress/types';
import type { StudentStatus } from '@/features/students/types';

type Percent = number | null;
type Group = { count: number; average_rating: number | null };

export type StudentReport = {
  student_id: string;
  full_name: string;
  date_from: string;
  date_to: string;
  lessons: {
    total: number;
    average_rating: number | null;
    completed: number;
    partial: number;
    repeat: number;
    by_type: (Group & { lesson_type: LessonType })[];
    by_subject: (Group & { subject: SubjectRef })[];
  };
  homework: {
    completed: number;
    incomplete: number;
    excused: number;
    assigned: number;
    completion_rate: Percent;
  };
  mistakes: { noticed: number; noticed_major: number; corrected: number; still_open: number };
  attendance: AttendanceSummary;
  revision: {
    done: number;
    missed: number;
    cancelled: number;
    pending: number;
    moved: number;
    completion_rate: Percent;
  };
};

export type ClassRow = {
  student_id: string;
  full_name: string;
  status: StudentStatus;
  lessons: number;
  average_rating: number | null;
  homework_rate: Percent;
  homework_reviewed: number;
  mistakes_open: number;
  attendance_rate: Percent;
  attendance_marked: number;
  revision_rate: Percent;
  revision_counted: number;
};

export type ClassReport = { date_from: string; date_to: string; students: ClassRow[] };
