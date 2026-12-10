import type { SubjectRef } from '@/features/progress/types';

export type HomeworkStatus = 'assigned' | 'completed' | 'incomplete' | 'excused';
export type ReviewStatus = Exclude<HomeworkStatus, 'assigned'>;
export const REVIEW_STATUSES: ReviewStatus[] = ['completed', 'incomplete', 'excused'];

/** What parents and students get; the Muallim also gets the void fields. */
export type Homework = {
  id: string;
  student_id: string;
  subject: SubjectRef | null;
  title: string;
  instructions: string | null;
  assigned_on: string;
  due_on: string;
  status: HomeworkStatus;
  reviewed_on: string | null;
  quality_rating: number | null;
  review_remarks: string | null;
  created_at: string;
  /** When a linked parent marked it as seen (MU-065). */
  seen_at: string | null;
  /** Muallim only: the parent who marked it as seen. */
  seen_by_name?: string | null;
  voided_at?: string | null;
  void_reason?: string | null;
};

export type HomeworkDue = Homework & { student_name: string };

export type HomeworkPage = { items: Homework[]; total: number; limit: number; offset: number };

export type HomeworkFilter = { statuses: HomeworkStatus[]; includeVoided: boolean };

export type HomeworkInput = {
  title: string;
  instructions: string | null;
  subject_id: string | null;
  assigned_on: string;
  due_on: string;
};

export type ReviewInput = {
  status: ReviewStatus;
  reviewed_on: string;
  quality_rating: number | null;
  review_remarks: string | null;
};
