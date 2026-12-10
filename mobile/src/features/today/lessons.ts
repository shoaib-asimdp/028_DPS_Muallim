import type { ApiErrorDetail } from '@/api/errors';
import {
  emptyForm,
  validateProgressForm,
  type PortionMode,
  type ProgressFormErrors,
  type ProgressFormValues,
} from '@/features/progress/form';
import type { LessonType, ProgressInput, Surah } from '@/features/progress/types';

/** What the Today lessons view asks per student; the rest is shared by the class. */
export type LessonRow = Pick<
  ProgressFormValues,
  | 'surahFrom'
  | 'ayahFrom'
  | 'surahTo'
  | 'ayahTo'
  | 'pageFrom'
  | 'pageTo'
  | 'bookLesson'
  | 'portionText'
  | 'rating'
>;

export type SharedLesson = {
  date: string;
  subjectId: string;
  lessonType: LessonType;
  mode: PortionMode;
  /** In pages mode, the book for the whole class (MU-070); null for the Quran. */
  bookId?: string | null;
};

/** One row of a bulk save; `id` is made on the phone so a resend is recognised (MU-064). */
export type BulkEntry = ProgressInput & { student_id: string; id?: string };

export const emptyRow = (): LessonRow => ({
  surahFrom: null,
  ayahFrom: '',
  surahTo: null,
  ayahTo: '',
  pageFrom: '',
  pageTo: '',
  bookLesson: '',
  portionText: '',
  rating: '',
});

/** Nothing typed for this student: they are skipped, not an error. */
export function isBlankRow(row: LessonRow, mode: PortionMode): boolean {
  if (row.rating) {
    return false;
  }
  switch (mode) {
    case 'ayahs':
      return row.surahFrom === null && !row.ayahFrom.trim() && !row.ayahTo.trim();
    case 'pages':
      return !row.pageFrom.trim() && !row.pageTo.trim();
    case 'lesson':
      return !row.bookLesson.trim();
    default:
      return !row.portionText.trim();
  }
}

/** Check every filled row; entries come back in the order of `rows`. */
export function buildBulk(
  rows: { studentId: string; row: LessonRow }[],
  shared: SharedLesson,
  surahs: Surah[] | undefined,
): { ok: true; entries: BulkEntry[] } | { ok: false; errors: Record<string, ProgressFormErrors> } {
  const entries: BulkEntry[] = [];
  const errors: Record<string, ProgressFormErrors> = {};
  for (const { studentId, row } of rows) {
    if (isBlankRow(row, shared.mode)) {
      continue;
    }
    const values: ProgressFormValues = {
      ...emptyForm(shared.date),
      ...row,
      subjectId: shared.subjectId,
      lessonType: shared.lessonType,
      mode: shared.mode,
      bookId: shared.mode === 'pages' ? (shared.bookId ?? null) : null,
    };
    const checked = validateProgressForm(values, surahs);
    if (checked.ok) {
      entries.push({ ...checked.input, student_id: studentId });
    } else {
      errors[studentId] = checked.errors;
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, entries };
}

/** Server details name rows as `entries.<n>.<field>`: put each back on its student. */
export function rowErrors(
  details: ApiErrorDetail[],
  studentIds: string[],
  prefix = 'entries',
): Record<string, Record<string, string>> {
  const result: Record<string, Record<string, string>> = {};
  for (const { field, issue } of details) {
    const match = new RegExp(`^${prefix}\\.(\\d+)\\.(\\w+)$`).exec(field);
    const studentId = match ? studentIds[Number(match[1])] : undefined;
    if (match && studentId) {
      const key = match[2] === 'student_id' ? 'student' : match[2];
      result[studentId] = { ...result[studentId], [key]: result[studentId]?.[key] ?? issue };
    }
  }
  return result;
}
