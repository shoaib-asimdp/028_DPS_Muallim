import type { Portion, SubjectRef } from '@/features/progress/types';

export type RevisionStatus = 'pending' | 'done' | 'missed' | 'cancelled';
export type RevisionResult = Exclude<RevisionStatus, 'pending'>;
export const RESULTS: RevisionResult[] = ['done', 'missed', 'cancelled'];

export type RevisionLink = { id: string; scheduled_for: string };

/** What parents and students get; the Muallim also gets `recorded_by` and `updated_at`. */
export type Revision = Portion & {
  id: string;
  student_id: string;
  subject: SubjectRef | null;
  scheduled_for: string;
  status: RevisionStatus;
  completed_on: string | null;
  quality_rating: number | null;
  remarks: string | null;
  rescheduled_from: RevisionLink | null;
  rescheduled_to: RevisionLink | null;
  created_at: string;
  recorded_by?: string;
  updated_at?: string;
};

export type RevisionDue = Revision & { student_name: string };

export type RevisionPage = { items: Revision[]; total: number; limit: number; offset: number };

export type RevisionFilter = {
  statuses: RevisionStatus[];
  newestFirst: boolean;
  from?: string;
  to?: string;
};

export type RevisionInput = Portion & { scheduled_for: string; subject_id: string | null };

export type ResultInput = {
  status: RevisionResult;
  completed_on?: string;
  quality_rating?: number | null;
  remarks: string | null;
};

export type RescheduleInput = { scheduled_for: string; remarks: string | null };
