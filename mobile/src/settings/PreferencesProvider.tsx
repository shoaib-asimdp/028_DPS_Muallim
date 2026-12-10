import { getLocales } from 'expo-localization';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { I18nManager, Platform } from 'react-native';

import { isRtlLanguage, resolveLanguage, setLanguage, type Language } from '@/i18n';
import { ThemeProvider, type ColorScheme } from '@/theme';

import {
  loadPreferences,
  savePreferences,
  type LanguageChoice,
  type Preferences,
  type ThemeChoice,
} from './store';
import { useSystemColorScheme } from './systemScheme';

type PreferencesValue = {
  preferences: Preferences;
  language: Language;
  scheme: ColorScheme;
  /** The layout direction changes on the next start (React Native's rule). */
  restartNeeded: boolean;
  chooseLanguage: (language: LanguageChoice) => void;
  chooseTheme: (theme: ThemeChoice) => void;
};

const PreferencesContext = createContext<PreferencesValue | null>(null);

/** The layout direction this run started with differs from the language's. */
function directionDiffers(language: Language): boolean {
  return Platform.OS !== 'web' && I18nManager.isRTL !== isRtlLanguage(language);
}

/**
 * Language and theme for this phone (MU-067). Nothing renders until the saved choice is
 * read, so the first screen already has the right language and colours.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const system = useSystemColorScheme();
  const deviceLanguage = getLocales()[0]?.languageCode;

  useEffect(() => {
    let cancelled = false;
    void loadPreferences().then((loaded) => {
      if (!cancelled) {
        setPreferences(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const language = resolveLanguage(preferences?.language ?? 'system', deviceLanguage);
  setLanguage(language); // before the screens below render their text

  // Right to left for Urdu, left to right otherwise (also on a phone set to Arabic). React
  // Native applies a new direction from the next start.
  const restartNeeded = preferences !== null && directionDiffers(language);
  useEffect(() => {
    if (restartNeeded) {
      const rtl = isRtlLanguage(language);
      I18nManager.allowRTL(rtl);
      I18nManager.forceRTL(rtl);
    }
  }, [restartNeeded, language]);

  const update = useCallback((change: Partial<Preferences>) => {
    setPreferences((previous) => {
      const next = { ...(previous ?? { language: 'system', theme: 'system' }), ...change };
      void savePreferences(next).catch(() => undefined); // kept for this run either way
      return next;
    });
  }, []);
  const chooseLanguage = useCallback(
    (choice: LanguageChoice) => update({ language: choice }),
    [update],
  );
  const chooseTheme = useCallback((choice: ThemeChoice) => update({ theme: choice }), [update]);

  const themeChoice = preferences?.theme ?? 'system';
  const scheme: ColorScheme = themeChoice === 'system' ? system : themeChoice;

  const value = useMemo(
    () =>
      preferences
        ? { preferences, language, scheme, restartNeeded, chooseLanguage, chooseTheme }
        : null,
    [preferences, language, scheme, restartNeeded, chooseLanguage, chooseTheme],
  );
  if (!value) {
    return null; // the splash screen stays up meanwhile
  }
  return (
    <PreferencesContext.Provider value={value}>
      <ThemeProvider scheme={scheme}>{children}</ThemeProvider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return value;
}
