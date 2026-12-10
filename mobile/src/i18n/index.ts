import { en, type StringKey } from './en';
import { ur } from './ur';

export type { StringKey };

/** The app's languages (MU-067): English, and Urdu written right to left. */
export type Language = 'en' | 'ur';
export const LANGUAGES: readonly Language[] = ['en', 'ur'];

const tables: Record<Language, Record<StringKey, string>> = { en, ur };
let current: Language = 'en';

/** Switch the language of t(); the preferences provider re-renders the screens. */
export function setLanguage(language: Language): void {
  current = language;
}

export function getLanguage(): Language {
  return current;
}

export function isRtlLanguage(language: Language = current): boolean {
  return language === 'ur';
}

/** "Phone setting" means Urdu on a phone set to Urdu, and English otherwise. */
export function resolveLanguage(
  choice: Language | 'system',
  deviceLanguage: string | null | undefined,
): Language {
  if (choice !== 'system') {
    return choice;
  }
  return deviceLanguage === 'ur' ? 'ur' : 'en';
}

/**
 * Look up a UI string in the current language. All user-facing text goes through t().
 * `{name}` placeholders are filled from `params`.
 */
export function t(key: StringKey, params?: Record<string, string | number>): string {
  const text: string = tables[current][key] ?? en[key];
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** For keys built from server values (e.g. audit actions): `fallback` when unknown. */
export function tOr(key: string, fallback: string): string {
  return key in en ? t(key as StringKey) : fallback;
}
