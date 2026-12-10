import AsyncStorage from '@react-native-async-storage/async-storage';

/** Display preferences for this phone (MU-067). Not secret, the same for every account. */
export type LanguageChoice = 'system' | 'en' | 'ur';
export type ThemeChoice = 'system' | 'light' | 'dark';
export type Preferences = { language: LanguageChoice; theme: ThemeChoice };

export const PREFERENCES_KEY = 'muallim.preferences';
export const DEFAULT_PREFERENCES: Preferences = { language: 'system', theme: 'system' };

const LANGUAGES: readonly LanguageChoice[] = ['system', 'en', 'ur'];
const THEMES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

export async function loadPreferences(): Promise<Preferences> {
  try {
    const raw = await AsyncStorage.getItem(PREFERENCES_KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Preferences>) : {};
    return {
      language: LANGUAGES.includes(saved.language as LanguageChoice)
        ? (saved.language as LanguageChoice)
        : DEFAULT_PREFERENCES.language,
      theme: THEMES.includes(saved.theme as ThemeChoice)
        ? (saved.theme as ThemeChoice)
        : DEFAULT_PREFERENCES.theme,
    };
  } catch {
    return DEFAULT_PREFERENCES; // unreadable: start with the phone's settings
  }
}

export async function savePreferences(preferences: Preferences): Promise<void> {
  await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
}
