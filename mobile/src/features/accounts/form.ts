import { z } from 'zod';

import type { ParentInput } from './types';

/** Same rule as the server (users.login_id): a username or a phone number both fit. */
export const LOGIN_ID_PATTERN = /^[A-Za-z0-9._+-]{3,64}$/;
const PHONE_PATTERN = /^\+?[0-9][0-9 ()-]{5,19}$/;

export const loginIdSchema = z.string().trim().regex(LOGIN_ID_PATTERN, {
  error: 'Use 3–64 letters, digits or . _ + - (no spaces). A phone number works too.',
});

export const parentFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, { error: 'Enter the parent’s name.' })
    .max(120, { error: 'Use at most 120 characters.' }),
  loginId: loginIdSchema,
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || PHONE_PATTERN.test(value), {
      error: 'Enter digits, optionally starting with +, for example +92 300 1234567.',
    }),
});

export type ParentFormValues = z.input<typeof parentFormSchema>;
export type ParentFormErrors = Partial<Record<keyof ParentFormValues, string>>;

export const PARENT_SERVER_FIELDS: Record<string, keyof ParentFormValues> = {
  full_name: 'fullName',
  login_id: 'loginId',
  phone: 'phone',
};

export function validateParentForm(
  values: ParentFormValues,
): { ok: true; input: ParentInput } | { ok: false; errors: ParentFormErrors } {
  const result = parentFormSchema.safeParse(values);
  if (result.success) {
    return {
      ok: true,
      input: {
        full_name: result.data.fullName,
        login_id: result.data.loginId,
        phone: result.data.phone || null,
      },
    };
  }
  const { fieldErrors } = z.flattenError(result.error);
  return {
    ok: false,
    errors: {
      fullName: fieldErrors.fullName?.[0],
      loginId: fieldErrors.loginId?.[0],
      phone: fieldErrors.phone?.[0],
    },
  };
}
