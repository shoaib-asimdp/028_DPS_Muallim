import { addDays, isIsoDate } from '@/utils/dates';

import type { Homework, HomeworkInput, ReviewInput, ReviewStatus } from './types';

export type HomeworkFormValues = {
  title: string;
  instructions: string;
  /** '' = no subject. */
  subjectId: string;
  assignedOn: string;
  dueOn: string;
};

/** Errors keyed by API field name, so server errors land on the same fields. */
export type HomeworkFormErrors = Partial<Record<keyof HomeworkInput | 'student', string>>;

export function emptyHomeworkForm(today: string): HomeworkFormValues {
  return {
    title: '',
    instructions: '',
    subjectId: '',
    assignedOn: today,
    dueOn: addDays(today, 1),
  };
}

export function homeworkFormFrom(item: Homework): HomeworkFormValues {
  return {
    title: item.title,
    instructions: item.instructions ?? '',
    subjectId: item.subject?.id ?? '',
    assignedOn: item.assigned_on,
    dueOn: item.due_on,
  };
}

export function validateHomeworkForm(
  values: HomeworkFormValues,
): { ok: true; input: HomeworkInput } | { ok: false; errors: HomeworkFormErrors } {
  const errors: HomeworkFormErrors = {};
  const input: HomeworkInput = {
    title: values.title.trim(),
    instructions: values.instructions.trim() || null,
    subject_id: values.subjectId || null,
    assigned_on: values.assignedOn.trim(),
    due_on: values.dueOn.trim(),
  };
  if (!input.title) {
    errors.title = 'Give the homework a title.';
  } else if (input.title.length > 200) {
    errors.title = 'Use at most 200 characters.';
  }
  if (input.instructions && input.instructions.length > 2000) {
    errors.instructions = 'Use at most 2000 characters.';
  }
  if (!isIsoDate(input.assigned_on)) {
    errors.assigned_on = 'Enter a date like 2026-03-01.';
  }
  if (!isIsoDate(input.due_on)) {
    errors.due_on = 'Enter a date like 2026-03-01.';
  } else if (!errors.assigned_on && input.due_on < input.assigned_on) {
    errors.due_on = 'The due date cannot be before the assigned date.';
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, input };
}

export type ReviewValues = {
  status: ReviewStatus | '';
  reviewedOn: string;
  rating: '' | '1' | '2' | '3' | '4' | '5';
  remarks: string;
};

export type ReviewErrors = Partial<Record<keyof ReviewInput, string>>;

export function reviewFrom(item: Homework, today: string): ReviewValues {
  return {
    status: item.status === 'assigned' ? '' : item.status,
    reviewedOn: item.reviewed_on ?? today,
    rating: (item.quality_rating ? String(item.quality_rating) : '') as ReviewValues['rating'],
    remarks: item.review_remarks ?? '',
  };
}

export function validateReview(
  values: ReviewValues,
  assignedOn: string,
): { ok: true; input: ReviewInput } | { ok: false; errors: ReviewErrors } {
  const errors: ReviewErrors = {};
  const reviewedOn = values.reviewedOn.trim();
  if (!values.status) {
    errors.status = 'Choose how the homework went.';
  }
  if (!isIsoDate(reviewedOn)) {
    errors.reviewed_on = 'Enter a date like 2026-03-01.';
  } else if (reviewedOn < assignedOn) {
    errors.reviewed_on = 'The review date cannot be before the assigned date.';
  }
  if (values.remarks.trim().length > 2000) {
    errors.review_remarks = 'Use at most 2000 characters.';
  }
  if (!values.status || Object.keys(errors).length) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    input: {
      status: values.status,
      reviewed_on: reviewedOn,
      // Excused homework is not rated.
      quality_rating: values.status !== 'excused' && values.rating ? Number(values.rating) : null,
      review_remarks: values.remarks.trim() || null,
    },
  };
}
