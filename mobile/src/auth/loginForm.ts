import { z } from 'zod';

/**
 * Client-side checks for quick feedback only; the server decides. The password is not
 * trimmed (spaces are part of it) and only its presence is checked here.
 */
export const loginFormSchema = z.object({
  loginId: z
    .string()
    .trim()
    .min(1, { error: 'Enter your login ID.' })
    .max(64, { error: 'Login ID is at most 64 characters.' }),
  password: z
    .string()
    .min(1, { error: 'Enter your password.' })
    .max(1024, { error: 'Password is too long.' }),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type LoginFormErrors = Partial<Record<keyof LoginFormValues, string>>;

/** Validate; returns the cleaned values or the first error per field. */
export function validateLoginForm(
  values: LoginFormValues,
): { ok: true; values: LoginFormValues } | { ok: false; errors: LoginFormErrors } {
  const result = loginFormSchema.safeParse(values);
  if (result.success) {
    return { ok: true, values: result.data };
  }
  const { fieldErrors } = z.flattenError(result.error);
  return {
    ok: false,
    errors: { loginId: fieldErrors.loginId?.[0], password: fieldErrors.password?.[0] },
  };
}

/** Same bounds as the server policy (10-72 bytes); the server has the final say. */
export const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_BYTES = 72;

function utf8Length(value: string): number {
  return new TextEncoder().encode(value.normalize('NFKC')).length;
}

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: 'Enter your current password.' }),
    newPassword: z
      .string()
      .refine((value) => value.trim().length > 0, { error: 'Enter a new password.' })
      .refine((value) => value.trim().length === 0 || value.length >= MIN_PASSWORD_LENGTH, {
        error: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
      })
      .refine((value) => utf8Length(value) <= MAX_PASSWORD_BYTES, {
        error: 'This password is too long.',
      }),
    confirmPassword: z.string(),
  })
  .refine((values) => values.confirmPassword === values.newPassword, {
    path: ['confirmPassword'],
    error: "The passwords don't match.",
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ['newPassword'],
    error: 'Choose a password different from your current one.',
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
export type ChangePasswordErrors = Partial<Record<keyof ChangePasswordValues, string>>;

export function validateChangePassword(
  values: ChangePasswordValues,
): { ok: true; values: ChangePasswordValues } | { ok: false; errors: ChangePasswordErrors } {
  const result = changePasswordSchema.safeParse(values);
  if (result.success) {
    return { ok: true, values: result.data };
  }
  const { fieldErrors } = z.flattenError(result.error);
  return {
    ok: false,
    errors: {
      currentPassword: fieldErrors.currentPassword?.[0],
      newPassword: fieldErrors.newPassword?.[0],
      confirmPassword: fieldErrors.confirmPassword?.[0],
    },
  };
}
