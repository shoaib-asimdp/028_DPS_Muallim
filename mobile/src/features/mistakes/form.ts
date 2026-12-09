import { emptyForm, validateProgressForm, type PortionMode } from '@/features/progress/form';
import type { Portion, ProgressEntry, Surah } from '@/features/progress/types';
import { isIsoDate } from '@/utils/dates';

import type {
  CorrectionInput,
  CorrectionResult,
  Mistake,
  MistakeCategory,
  MistakeInput,
  MistakeSeverity,
} from './types';

export type LocationMode = 'none' | PortionMode;
export const LOCATION_MODES: LocationMode[] = ['none', 'ayahs', 'pages', 'lesson', 'text'];

export type MistakeFormValues = {
  category: MistakeCategory | '';
  severity: MistakeSeverity;
  description: string;
  noticedOn: string;
  /** '' = no subject. */
  subjectId: string;
  progressEntryId: string | null;
  mode: LocationMode;
  surahFrom: number | null;
  ayahFrom: string;
  surahTo: number | null;
  ayahTo: string;
  pageFrom: string;
  pageTo: string;
  bookLesson: string;
  portionText: string;
};

export type MistakeFormErrors = Partial<Record<keyof MistakeInput | 'portion' | 'student', string>>;

const NO_PORTION: Portion = {
  surah_from: null,
  ayah_from: null,
  surah_to: null,
  ayah_to: null,
  page_from: null,
  page_to: null,
  book_lesson: null,
  portion_text: null,
};

const text = (value: number | null) => (value === null ? '' : String(value));

function locationMode(portion: Portion): LocationMode {
  if (portion.surah_from !== null) return 'ayahs';
  if (portion.page_from !== null) return 'pages';
  if (portion.book_lesson !== null) return 'lesson';
  return portion.portion_text ? 'text' : 'none';
}

function locationValues(portion: Portion) {
  return {
    mode: locationMode(portion),
    surahFrom: portion.surah_from,
    ayahFrom: text(portion.ayah_from),
    surahTo: portion.surah_to !== portion.surah_from ? portion.surah_to : null,
    ayahTo: text(portion.ayah_to),
    pageFrom: text(portion.page_from),
    pageTo: text(portion.page_to),
    bookLesson: text(portion.book_lesson),
    portionText: portion.portion_text ?? '',
  };
}

export function emptyMistakeForm(today: string): MistakeFormValues {
  return {
    category: '',
    severity: 'minor',
    description: '',
    noticedOn: today,
    subjectId: '',
    progressEntryId: null,
    ...locationValues(NO_PORTION),
  };
}

/** Noticed in a lesson: link it and start from its subject, date and portion. */
export function mistakeFormFromLesson(entry: ProgressEntry): MistakeFormValues {
  return {
    ...emptyMistakeForm(entry.entry_date),
    subjectId: entry.subject.id,
    progressEntryId: entry.id,
    ...locationValues(entry),
  };
}

export function mistakeFormFrom(item: Mistake): MistakeFormValues {
  return {
    category: item.category,
    severity: item.severity,
    description: item.description,
    noticedOn: item.noticed_on,
    subjectId: item.subject?.id ?? '',
    progressEntryId: item.progress_entry_id ?? null,
    ...locationValues(item),
  };
}

/** Same checks as the server; the location is optional and checked like a lesson portion. */
export function validateMistakeForm(
  values: MistakeFormValues,
  surahs: Surah[] | undefined,
): { ok: true; input: MistakeInput } | { ok: false; errors: MistakeFormErrors } {
  const errors: MistakeFormErrors = {};
  const description = values.description.trim();
  if (!values.category) {
    errors.category = 'Choose what kind of mistake it is.';
  }
  if (!description) {
    errors.description = 'Describe the mistake.';
  } else if (description.length > 2000) {
    errors.description = 'Use at most 2000 characters.';
  }
  if (!isIsoDate(values.noticedOn.trim())) {
    errors.noticed_on = 'Enter a date like 2026-03-01.';
  }
  let portion = NO_PORTION;
  if (values.mode !== 'none') {
    const checked = validateProgressForm(
      {
        ...emptyForm(values.noticedOn),
        ...values,
        rating: '',
        remarks: '',
        subjectId: 'any',
        mode: values.mode,
      },
      surahs,
    );
    if (checked.ok) {
      const { surah_from, ayah_from, surah_to, ayah_to, page_from, page_to, book_lesson } =
        checked.input;
      portion = {
        surah_from,
        ayah_from,
        surah_to,
        ayah_to,
        page_from,
        page_to,
        book_lesson,
        portion_text: checked.input.portion_text,
      };
    } else {
      const { subject_id: _subject, entry_date: _date, ...portionErrors } = checked.errors;
      Object.assign(errors, portionErrors);
    }
  } else if (values.portionText.trim()) {
    portion = { ...NO_PORTION, portion_text: values.portionText.trim() };
  }
  if (Object.keys(errors).length || !values.category) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    input: {
      ...portion,
      category: values.category,
      severity: values.severity,
      description,
      noticed_on: values.noticedOn.trim(),
      subject_id: values.subjectId || null,
      progress_entry_id: values.progressEntryId,
    },
  };
}

export type CheckValues = { result: CorrectionResult | ''; checkedOn: string; remarks: string };
export type CheckErrors = Partial<Record<keyof CorrectionInput, string>>;

export function validateCheck(
  values: CheckValues,
  noticedOn: string,
): { ok: true; input: CorrectionInput } | { ok: false; errors: CheckErrors } {
  const errors: CheckErrors = {};
  const checkedOn = values.checkedOn.trim();
  if (!values.result) {
    errors.result = 'Choose how it went.';
  }
  if (!isIsoDate(checkedOn)) {
    errors.checked_on = 'Enter a date like 2026-03-01.';
  } else if (checkedOn < noticedOn) {
    errors.checked_on = 'The check cannot be before the mistake was noticed.';
  }
  if (values.remarks.trim().length > 2000) {
    errors.remarks = 'Use at most 2000 characters.';
  }
  if (!values.result || Object.keys(errors).length) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    input: { result: values.result, checked_on: checkedOn, remarks: values.remarks.trim() || null },
  };
}
