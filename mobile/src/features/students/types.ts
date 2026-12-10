import type { MeetingProvider } from '@/features/meetings/types';

export type StudentStatus = 'active' | 'paused' | 'left';
/** `current` = active + paused (the Muallim's default list). */
export type StudentFilter = 'current' | 'paused' | 'left' | 'all';

/** What the Muallim sees. Parents and students get the same minus the private fields. */
export type Student = {
  id: string;
  full_name: string;
  enrolled_on: string; // YYYY-MM-DD
  status: StudentStatus;
  left_on: string | null;
  muallim_notes?: string | null;
  has_login?: boolean;
  /** The student's own login (Muallim, single-student responses only). */
  login?: LoginSummary | null;
  /** Which app the student's own meeting link is for (Muallim only, MU-076). Never the link. */
  meeting_provider?: MeetingProvider | null;
};

export type LoginSummary = {
  user_id: string;
  login_id: string;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
};

export type StudentPage = { items: Student[]; total: number; limit: number; offset: number };

export type StudentInput = {
  full_name: string;
  enrolled_on: string;
  muallim_notes: string | null;
};

export type StudentChanges = Partial<
  StudentInput & { status: StudentStatus; left_on: string | null }
>;
