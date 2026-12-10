import { en, type StringKey } from './en';

export type { StringKey };

/**
 * Look up a UI string. All user-facing text goes through t() so another language
 * (e.g. Urdu, right-to-left) can be added later without touching screens.
 * `{name}` placeholders are filled from `params`.
 */
export function t(key: StringKey, params?: Record<string, string | number>): string {
  const text: string = en[key];
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** For keys built from server values (e.g. audit actions): `fallback` when unknown. */
export function tOr(key: string, fallback: string): string {
  return key in en ? en[key as StringKey] : fallback;
}
