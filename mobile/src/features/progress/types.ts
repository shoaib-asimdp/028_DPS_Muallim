export type LessonType = 'sabaq' | 'sabqi' | 'manzil' | 'general';
export type LessonOutcome = 'completed' | 'partial' | 'repeat';
export const LESSON_TYPES: LessonType[] = ['sabaq', 'sabqi', 'manzil', 'general'];
export const OUTCOMES: LessonOutcome[] = ['completed', 'partial', 'repeat'];

export type Portion = {
  surah_from: number | null;
  ayah_from: number | null;
  surah_to: number | null;
  ayah_to: number | null;
  page_from: number | null;
  page_to: number | null;
  book_lesson: number | null;
  portion_text: string | null;
};

export type SubjectRef = { id: string; name: string; kind: string };

/** What parents and students get; the Muallim also gets the void fields. */
export type ProgressEntry = Portion & {
  id: string;
  student_id: string;
  subject: SubjectRef;
  /** The book the pages are in (MU-070); none for the Quran's pages. */
  book?: { id: string; title: string } | null;
  entry_date: string;
  lesson_type: LessonType;
  quality_rating: number | null;
  outcome: LessonOutcome;
  remarks: string | null;
  created_at: string;
  voided_at?: string | null;
  void_reason?: string | null;
};

export type ProgressPage = {
  items: ProgressEntry[];
  total: number;
  limit: number;
  offset: number;
};

export type ProgressInput = Portion & {
  subject_id: string;
  book_id?: string | null;
  entry_date: string;
  lesson_type: LessonType;
  outcome: LessonOutcome;
  quality_rating: number | null;
  remarks: string | null;
};

export type SubjectProgress = {
  subject: SubjectRef;
  latest: ProgressEntry;
  entries_last_30_days: number;
  average_rating_last_30_days: number | null;
};

export type Surah = { id: number; name_en: string; name_ar: string; ayah_count: number };

export type AuditEntry = {
  id: number;
  action: string;
  actor_name: string | null;
  created_at: string;
  changes: { before?: Record<string, unknown>; after?: Record<string, unknown> } | null;
};

export type ProgressFilter = { subjectId: string | null; includeVoided: boolean };
