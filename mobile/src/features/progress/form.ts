import { isIsoDate } from '@/utils/dates';

import type {
  LessonOutcome,
  LessonType,
  Portion,
  ProgressEntry,
  ProgressInput,
  Surah,
} from './types';

export type PortionMode = 'ayahs' | 'pages' | 'lesson' | 'text';
export const PORTION_MODES: PortionMode[] = ['ayahs', 'pages', 'lesson', 'text'];
export const MUSHAF_PAGES = 604;
/** The most pages a book may have (MU-070); the server checks the book's own count. */
export const BOOK_PAGE_LIMIT = 2000;

/** Everything the form edits, as typed (numbers stay text until checked). */
export type ProgressFormValues = {
  subjectId: string;
  entryDate: string;
  lessonType: LessonType;
  outcome: LessonOutcome;
  rating: '' | '1' | '2' | '3' | '4' | '5';
  remarks: string;
  mode: PortionMode;
  surahFrom: number | null;
  ayahFrom: string;
  surahTo: number | null;
  ayahTo: string;
  pageFrom: string;
  pageTo: string;
  /** The book the pages are in (MU-070); null for the Quran's pages. */
  bookId: string | null;
  bookLesson: string;
  portionText: string;
};

/** Errors keyed by API field name, so server errors land on the same fields. */
export type ProgressFormErrors = Partial<
  Record<keyof ProgressInput | 'portion' | 'entry' | 'student', string>
>;

/** The usual way each kind of subject is measured. */
export function defaultMode(subjectKind: string | undefined): PortionMode {
  switch (subjectKind) {
    case 'hifz':
    case 'nazra':
    case 'tajweed':
      return 'ayahs';
    case 'qaida':
    case 'arabic':
      return 'lesson';
    default:
      return 'text';
  }
}

export function emptyForm(today: string): ProgressFormValues {
  return {
    subjectId: '',
    entryDate: today,
    lessonType: 'sabaq',
    outcome: 'completed',
    rating: '',
    remarks: '',
    mode: 'ayahs',
    surahFrom: null,
    ayahFrom: '',
    surahTo: null,
    ayahTo: '',
    pageFrom: '',
    pageTo: '',
    bookId: null,
    bookLesson: '',
    portionText: '',
  };
}

const text = (value: number | null) => (value === null ? '' : String(value));

export function formFromEntry(entry: ProgressEntry): ProgressFormValues {
  const mode: PortionMode =
    entry.surah_from !== null
      ? 'ayahs'
      : entry.page_from !== null
        ? 'pages'
        : entry.book_lesson !== null
          ? 'lesson'
          : 'text';
  return {
    subjectId: entry.subject.id,
    entryDate: entry.entry_date,
    lessonType: entry.lesson_type,
    outcome: entry.outcome,
    rating: (entry.quality_rating
      ? String(entry.quality_rating)
      : '') as ProgressFormValues['rating'],
    remarks: entry.remarks ?? '',
    mode,
    surahFrom: entry.surah_from,
    ayahFrom: text(entry.ayah_from),
    surahTo: entry.surah_to !== entry.surah_from ? entry.surah_to : null,
    ayahTo: text(entry.ayah_to),
    pageFrom: text(entry.page_from),
    pageTo: text(entry.page_to),
    bookId: entry.book?.id ?? null,
    bookLesson: text(entry.book_lesson),
    portionText: entry.portion_text ?? '',
  };
}

/** A whole number in range, or null when blank; 'bad' when typed but not valid. */
function whole(value: string, max: number): number | null | 'bad' {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    return 'bad';
  }
  const number = Number(trimmed);
  return number >= 1 && number <= max ? number : 'bad';
}

/** Checks matching the server's (V4); the server still has the final say. */
export function validateProgressForm(
  values: ProgressFormValues,
  surahs: Surah[] | undefined,
): { ok: true; input: ProgressInput } | { ok: false; errors: ProgressFormErrors } {
  const errors: ProgressFormErrors = {};
  const input: ProgressInput = {
    subject_id: values.subjectId,
    entry_date: values.entryDate.trim(),
    lesson_type: values.lessonType,
    outcome: values.outcome,
    quality_rating: values.rating ? Number(values.rating) : null,
    remarks: values.remarks.trim() || null,
    surah_from: null,
    ayah_from: null,
    surah_to: null,
    ayah_to: null,
    page_from: null,
    page_to: null,
    book_id: null,
    book_lesson: null,
    portion_text: values.portionText.trim() || null,
  };
  if (!values.subjectId) {
    errors.subject_id = 'Choose a subject.';
  }
  if (!isIsoDate(input.entry_date)) {
    errors.entry_date = 'Enter a date like 2026-03-01.';
  }
  if (input.remarks && input.remarks.length > 2000) {
    errors.remarks = 'Use at most 2000 characters.';
  }
  if (input.portion_text && input.portion_text.length > 300) {
    errors.portion_text = 'Use at most 300 characters.';
  }

  if (values.mode === 'ayahs') {
    const count = (id: number | null) =>
      surahs?.find((surah) => surah.id === id)?.ayah_count ?? 286;
    const from = values.surahFrom;
    const to = values.surahTo ?? from;
    if (from === null) {
      errors.surah_from = 'Choose the surah.';
    } else {
      input.surah_from = from;
      input.surah_to = to;
      const a1 = whole(values.ayahFrom, count(from));
      const a2 = whole(values.ayahTo, count(to));
      if (a1 === 'bad') {
        errors.ayah_from = `Enter an ayah from 1 to ${count(from)}.`;
      }
      if (a2 === 'bad') {
        errors.ayah_to = `Enter an ayah from 1 to ${count(to)}.`;
      }
      if (to !== null && to < from) {
        errors.surah_to = 'The last surah cannot come before the first.';
      }
      if (a2 !== null && a2 !== 'bad' && a1 === null) {
        errors.ayah_from = 'Give the first ayah too.';
      }
      if (typeof a1 === 'number' && typeof a2 === 'number' && to === from && a2 < a1) {
        errors.ayah_to = 'The last ayah cannot come before the first.';
      }
      input.ayah_from = typeof a1 === 'number' ? a1 : null;
      input.ayah_to = typeof a2 === 'number' ? a2 : null;
    }
  } else if (values.mode === 'pages') {
    const most = values.bookId ? BOOK_PAGE_LIMIT : MUSHAF_PAGES;
    const p1 = whole(values.pageFrom, most);
    const p2 = whole(values.pageTo, most);
    if (p1 === null || p1 === 'bad') {
      errors.page_from = `Enter a page from 1 to ${most}.`;
    }
    if (p2 === 'bad') {
      errors.page_to = `Enter a page from 1 to ${most}.`;
    }
    input.book_id = values.bookId;
    if (typeof p1 === 'number' && typeof p2 === 'number' && p2 < p1) {
      errors.page_to = 'The last page cannot come before the first.';
    }
    input.page_from = typeof p1 === 'number' ? p1 : null;
    input.page_to = typeof p2 === 'number' ? p2 : null;
  } else if (values.mode === 'lesson') {
    const lesson = whole(values.bookLesson, 999);
    if (lesson === null || lesson === 'bad') {
      errors.book_lesson = 'Enter the lesson number.';
    }
    input.book_lesson = typeof lesson === 'number' ? lesson : null;
  } else if (!input.portion_text) {
    errors.portion_text = 'Describe what was covered.';
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, input };
}

export type PortionValues = Pick<
  ProgressFormValues,
  | 'mode'
  | 'surahFrom'
  | 'ayahFrom'
  | 'surahTo'
  | 'ayahTo'
  | 'pageFrom'
  | 'pageTo'
  | 'bookLesson'
  | 'portionText'
>;
export type PortionErrors = Partial<Record<keyof Portion | 'portion', string>>;

/** Just the portion, with the lesson rules (used by mistakes and revision). */
export function validatePortion(
  values: PortionValues,
  surahs: Surah[] | undefined,
): { ok: true; portion: Portion } | { ok: false; errors: PortionErrors } {
  const checked = validateProgressForm(
    { ...emptyForm('2000-01-01'), ...values, bookId: null, subjectId: 'any' },
    surahs,
  );
  if (!checked.ok) {
    const { subject_id: _subject, entry_date: _date, ...errors } = checked.errors;
    return { ok: false, errors };
  }
  const { surah_from, ayah_from, surah_to, ayah_to, page_from, page_to, book_lesson } =
    checked.input;
  return {
    ok: true,
    portion: {
      surah_from,
      ayah_from,
      surah_to,
      ayah_to,
      page_from,
      page_to,
      book_lesson,
      portion_text: checked.input.portion_text,
    },
  };
}
