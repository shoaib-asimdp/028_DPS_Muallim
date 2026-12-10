import {
  validatePortion,
  type PortionErrors,
  type PortionMode,
  type PortionValues,
} from '@/features/progress/form';
import type { Surah } from '@/features/progress/types';
import { addDays, isIsoDate } from '@/utils/dates';

import type {
  RescheduleInput,
  ResultInput,
  Revision,
  RevisionInput,
  RevisionResult,
} from './types';

const DATE_HINT = 'Enter a date like 2026-03-01.';
const text = (value: number | null) => (value === null ? '' : String(value));

export type RevisionFormValues = PortionValues & { scheduledFor: string; subjectId: string };
export type RevisionFormErrors = PortionErrors &
  Partial<Record<'scheduled_for' | 'subject_id' | 'student' | 'items', string>>;

export function emptyRevisionForm(day: string, mode: PortionMode = 'pages'): RevisionFormValues {
  return {
    scheduledFor: day,
    subjectId: '',
    mode,
    surahFrom: null,
    ayahFrom: '',
    surahTo: null,
    ayahTo: '',
    pageFrom: '',
    pageTo: '',
    bookLesson: '',
    portionText: '',
  };
}

export function revisionFormFrom(item: Revision): RevisionFormValues {
  let mode: PortionMode = 'text';
  if (item.surah_from !== null) mode = 'ayahs';
  else if (item.page_from !== null) mode = 'pages';
  else if (item.book_lesson !== null) mode = 'lesson';
  return {
    scheduledFor: item.scheduled_for,
    subjectId: item.subject?.id ?? '',
    mode,
    surahFrom: item.surah_from,
    ayahFrom: text(item.ayah_from),
    surahTo: item.surah_to !== item.surah_from ? item.surah_to : null,
    ayahTo: text(item.ayah_to),
    pageFrom: text(item.page_from),
    pageTo: text(item.page_to),
    bookLesson: text(item.book_lesson),
    portionText: item.portion_text ?? '',
  };
}

/** One revision: a date and a portion (required, the lesson rules). */
export function validateRevisionForm(
  values: RevisionFormValues,
  surahs: Surah[] | undefined,
): { ok: true; input: RevisionInput } | { ok: false; errors: RevisionFormErrors } {
  const errors: RevisionFormErrors = {};
  const day = values.scheduledFor.trim();
  if (!isIsoDate(day)) {
    errors.scheduled_for = DATE_HINT;
  }
  const portion = validatePortion(values, surahs);
  if (!portion.ok) {
    Object.assign(errors, portion.errors);
  }
  if (!portion.ok || Object.keys(errors).length) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    input: { ...portion.portion, scheduled_for: day, subject_id: values.subjectId || null },
  };
}

// --- Spread pages over days --------------------------------------------------------------

export type PlanValues = {
  startOn: string;
  pageFrom: string;
  pageTo: string;
  days: string;
  subjectId: string;
};
export type PlanErrors = Partial<Record<keyof PlanValues, string>>;
export const MAX_PLAN_DAYS = 14;

/** Pages `from`–`to` split as evenly as possible over `days` consecutive days (earlier days
 * take the extra page). Never more days than pages. */
export function spreadPages(
  from: number,
  to: number,
  days: number,
  start: string,
): { scheduled_for: string; page_from: number; page_to: number }[] {
  const total = to - from + 1;
  const count = Math.max(1, Math.min(days, total));
  const base = Math.floor(total / count);
  const extra = total % count;
  const plan = [];
  let page = from;
  for (let index = 0; index < count; index += 1) {
    const size = base + (index < extra ? 1 : 0);
    plan.push({ scheduled_for: addDays(start, index), page_from: page, page_to: page + size - 1 });
    page += size;
  }
  return plan;
}

const whole = (value: string, min: number, max: number) => {
  const trimmed = value.trim();
  const number = Number(trimmed);
  return /^\d+$/.test(trimmed) && number >= min && number <= max ? number : null;
};

export function validatePlan(
  values: PlanValues,
): { ok: true; items: RevisionInput[] } | { ok: false; errors: PlanErrors } {
  const errors: PlanErrors = {};
  const start = values.startOn.trim();
  if (!isIsoDate(start)) {
    errors.startOn = DATE_HINT;
  }
  const from = whole(values.pageFrom, 1, 604);
  const to = whole(values.pageTo, 1, 604);
  const days = whole(values.days, 1, MAX_PLAN_DAYS);
  if (from === null) {
    errors.pageFrom = 'Enter a page from 1 to 604.';
  }
  if (to === null) {
    errors.pageTo = 'Enter a page from 1 to 604.';
  } else if (from !== null && to < from) {
    errors.pageTo = 'The last page cannot come before the first.';
  }
  if (days === null) {
    errors.days = `Enter 1 to ${MAX_PLAN_DAYS} days.`;
  }
  if (from === null || to === null || days === null || Object.keys(errors).length) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    items: spreadPages(from, to, days, start).map((day) => ({
      surah_from: null,
      ayah_from: null,
      surah_to: null,
      ayah_to: null,
      book_lesson: null,
      portion_text: null,
      ...day,
      subject_id: values.subjectId || null,
    })),
  };
}

// --- Result and reschedule ----------------------------------------------------------------

export type ResultValues = {
  status: RevisionResult | '';
  completedOn: string;
  rating: '' | '1' | '2' | '3' | '4' | '5';
  remarks: string;
};
export type ResultErrors = Partial<Record<keyof ResultInput, string>>;

export function resultValuesFrom(item: Revision, today: string): ResultValues {
  return {
    status: item.status === 'pending' ? '' : item.status,
    completedOn: item.completed_on ?? today,
    rating: item.quality_rating ? (String(item.quality_rating) as ResultValues['rating']) : '',
    remarks: item.remarks ?? '',
  };
}

/** The server's result rules: done has a day (not in the future) and maybe a rating; missed
 * only once the day has come. */
export function validateResult(
  values: ResultValues,
  scheduledFor: string,
  today: string,
): { ok: true; input: ResultInput } | { ok: false; errors: ResultErrors } {
  const errors: ResultErrors = {};
  const remarks = values.remarks.trim();
  if (!values.status) {
    errors.status = 'Choose how it went.';
  }
  if (values.status === 'missed' && scheduledFor > today) {
    errors.status = 'Only revision whose day has come can be missed. Cancel it instead.';
  }
  const completedOn = values.completedOn.trim();
  if (values.status === 'done') {
    if (!isIsoDate(completedOn)) {
      errors.completed_on = DATE_HINT;
    } else if (completedOn > today) {
      errors.completed_on = 'The day it was done cannot be in the future.';
    }
  }
  if (remarks.length > 2000) {
    errors.remarks = 'Use at most 2000 characters.';
  }
  if (!values.status || Object.keys(errors).length) {
    return { ok: false, errors };
  }
  if (values.status === 'done') {
    return {
      ok: true,
      input: {
        status: 'done',
        completed_on: completedOn,
        quality_rating: values.rating ? Number(values.rating) : null,
        remarks: remarks || null,
      },
    };
  }
  return { ok: true, input: { status: values.status, remarks: remarks || null } };
}

export type RescheduleValues = { scheduledFor: string; remarks: string };
export type RescheduleErrors = Partial<Record<keyof RescheduleInput, string>>;

/** The first day it can move to: after its own day, and not in the past. */
export function firstRescheduleDay(scheduledFor: string, today: string): string {
  const next = addDays(scheduledFor, 1);
  return next > today ? next : today;
}

export function validateReschedule(
  values: RescheduleValues,
  scheduledFor: string,
  today: string,
): { ok: true; input: RescheduleInput } | { ok: false; errors: RescheduleErrors } {
  const day = values.scheduledFor.trim();
  const errors: RescheduleErrors = {};
  if (!isIsoDate(day)) {
    errors.scheduled_for = DATE_HINT;
  } else if (day <= scheduledFor) {
    errors.scheduled_for = 'Choose a later day than the one it was scheduled for.';
  } else if (day < today) {
    errors.scheduled_for = 'The new day cannot be in the past.';
  }
  if (values.remarks.trim().length > 2000) {
    errors.remarks = 'Use at most 2000 characters.';
  }
  if (Object.keys(errors).length) {
    return { ok: false, errors };
  }
  return { ok: true, input: { scheduled_for: day, remarks: values.remarks.trim() || null } };
}
