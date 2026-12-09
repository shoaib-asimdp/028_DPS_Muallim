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
