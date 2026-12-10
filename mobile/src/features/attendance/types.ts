export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export const ATTENDANCE_STATUSES: AttendanceStatus[] = ['present', 'absent', 'late', 'excused'];

/** One student on the class list for a day; `status` null = not marked yet. */
export type ClassRow = {
  student_id: string;
  full_name: string;
  student_status: 'active' | 'paused' | 'left';
  status: AttendanceStatus | null;
  remarks: string | null;
};

export type ClassAttendance = {
  date: string;
  students: ClassRow[];
  /** Set on the phone's saved class list, used without a connection (MU-064). */
  offline?: boolean;
};

export type AttendanceMark = {
  student_id: string;
  status: AttendanceStatus;
  remarks: string | null;
};

export type AttendanceDay = { date: string; status: AttendanceStatus; remarks: string | null };

export type AttendanceSummary = Record<AttendanceStatus, number> & {
  marked: number;
  /** Present and late as a percentage of marked days; null when nothing is marked. */
  rate: number | null;
};

export type StudentAttendance = {
  student_id: string;
  date_from: string;
  date_to: string;
  days: AttendanceDay[];
  summary: AttendanceSummary;
};
