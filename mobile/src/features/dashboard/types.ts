import type { AttendanceStatus, AttendanceSummary } from '@/features/attendance/types';
import type { Homework } from '@/features/homework/types';
import type { ProgressEntry } from '@/features/progress/types';
import type { Revision } from '@/features/revision/types';
import type { StudentStatus } from '@/features/students/types';

export type DueCounts = { today: number; overdue: number };
export type MistakeCounts = { open: number; open_major: number };

/** A line of recent work; repeats for one student (or a marked class) come merged. */
export type Activity = {
  action: string;
  entity_type: string;
  entity_id: string | null;
  student_id: string | null;
  student_name: string | null;
  count: number;
  created_at: string;
};

export type MuallimDashboard = {
  role: 'muallim';
  on: string;
  students: { active: number; paused: number };
  attendance: Record<AttendanceStatus, number> & { expected: number; marked: number };
  homework: DueCounts;
  revision: DueCounts;
  mistakes: MistakeCounts;
  recent: Activity[];
};

export type ChildDashboard = {
  role: 'parent' | 'student';
  on: string;
  student: { id: string; full_name: string; status: StudentStatus };
  latest_lessons: ProgressEntry[];
  lessons_last_30: number;
  homework_pending: number;
  homework_overdue: number;
  next_homework: Homework[];
  mistakes: MistakeCounts;
  attendance_month: AttendanceSummary;
  revision_overdue: number;
  next_revision: Revision[];
};

export type Dashboard = MuallimDashboard | ChildDashboard;
