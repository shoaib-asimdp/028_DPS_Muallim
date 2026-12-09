import { en, type StringKey } from './en';

export type { StringKey };

/**
 * Look up a UI string. All user-facing text goes through t() so another language
 * (e.g. Urdu, right-to-left) can be added later without touching screens.
 * Interpolation is added when the first string needs it.
 */
export function t(key: StringKey): string {
  return en[key];
}
