import { z } from 'zod';

import { isIsoDate } from '@/utils/dates';

import type { StudentInput } from './types';

/** Quick client-side checks matching the API (MU-010); the server has the final say. */
export const studentFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, { error: 'Enter the student’s name.' })
    .max(120, { error: 'Use at most 120 characters.' }),
  enrolledOn: z.string().trim().refine(isIsoDate, { error: 'Enter a date like 2026-03-01.' }),
  notes: z.string().trim().max(2000, { error: 'Use at most 2000 characters.' }),
});

export type StudentFormValues = z.input<typeof studentFormSchema>;
export type StudentFormErrors = Partial<Record<keyof StudentFormValues, string>>;

/** Maps API field names onto the form's fields, for server validation errors. */
export const STUDENT_SERVER_FIELDS: Record<string, keyof StudentFormValues> = {
  full_name: 'fullName',
  enrolled_on: 'enrolledOn',
  muallim_notes: 'notes',
};

export function validateStudentForm(
  values: StudentFormValues,
): { ok: true; input: StudentInput } | { ok: false; errors: StudentFormErrors } {
  const result = studentFormSchema.safeParse(values);
  if (result.success) {
    return {
      ok: true,
      input: {
        full_name: result.data.fullName,
        enrolled_on: result.data.enrolledOn,
        muallim_notes: result.data.notes || null,
      },
    };
  }
  const { fieldErrors } = z.flattenError(result.error);
  return {
    ok: false,
    errors: {
      fullName: fieldErrors.fullName?.[0],
      enrolledOn: fieldErrors.enrolledOn?.[0],
      notes: fieldErrors.notes?.[0],
    },
  };
}
