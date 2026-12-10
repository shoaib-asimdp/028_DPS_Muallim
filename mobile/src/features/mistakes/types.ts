import type { Portion, SubjectRef } from '@/features/progress/types';

export type MistakeCategory =
  | 'tajweed'
  | 'makharij'
  | 'harakat'
  | 'memorization'
  | 'fluency'
  | 'grammar'
  | 'vocabulary'
  | 'writing'
  | 'other';
export const CATEGORIES: MistakeCategory[] = [
  'tajweed',
  'makharij',
  'harakat',
  'memorization',
  'fluency',
  'grammar',
  'vocabulary',
  'writing',
  'other',
];
export type MistakeSeverity = 'minor' | 'major';
export const SEVERITIES: MistakeSeverity[] = ['minor', 'major'];
export type MistakeStatus = 'open' | 'improving' | 'corrected';
export type CorrectionResult = 'not_corrected' | 'improving' | 'corrected';
export const RESULTS: CorrectionResult[] = ['not_corrected', 'improving', 'corrected'];

export type Correction = {
  id: string;
  checked_on: string;
  result: CorrectionResult;
  remarks: string | null;
  created_at: string;
};

/** What parents and students get; the Muallim also gets the lesson link and void fields. */
export type Mistake = Portion & {
  id: string;
  student_id: string;
  subject: SubjectRef | null;
  noticed_on: string;
  category: MistakeCategory;
  severity: MistakeSeverity;
  description: string;
  status: MistakeStatus;
  corrected_on: string | null;
  created_at: string;
  /** Only in the detail, newest first. */
  corrections: Correction[] | null;
  progress_entry_id?: string | null;
  voided_at?: string | null;
  void_reason?: string | null;
};

export type MistakePage = { items: Mistake[]; total: number; limit: number; offset: number };

export type MistakeFilter = { statuses: MistakeStatus[]; includeVoided: boolean };

export type MistakeInput = Portion & {
  category: MistakeCategory;
  severity: MistakeSeverity;
  description: string;
  noticed_on: string;
  subject_id: string | null;
  progress_entry_id: string | null;
};

export type CorrectionInput = {
  result: CorrectionResult;
  checked_on: string;
  remarks: string | null;
};
