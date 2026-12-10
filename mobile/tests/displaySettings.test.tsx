/** MU-067: Urdu (right to left) and a dark theme, chosen in the account section. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { getLocales } from 'expo-localization';
import { I18nManager, StyleSheet } from 'react-native';

import { getLanguage, resolveLanguage, setLanguage, t } from '@/i18n';
import { en } from '@/i18n/en';
import { ur } from '@/i18n/ur';
import { PREFERENCES_KEY } from '@/settings/store';
import { useSystemColorScheme } from '@/settings/systemScheme';
import { StatusChip } from '@/components/ui';
import { studentReportHtml } from '@/features/reports/pdf';
import { darkColors, colors as lightColors, ThemeProvider } from '@/theme';
import { formatDate, formatMonth } from '@/utils/dates';

import { openAccount, openApp, openSignedIn } from './appHarness';
import { studentReport } from './reportFixtures';

jest.mock('@/settings/systemScheme', () => ({ useSystemColorScheme: jest.fn(() => 'light') }));

const deviceLocales = jest.mocked(getLocales);
const systemScheme = jest.mocked(useSystemColorScheme);
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

/** What expo-localization reports for a phone in this language (the fields the app reads). */
const phone = (languageCode: string, languageTag: string, textDirection: 'ltr' | 'rtl') =>
  [{ languageCode, languageTag, textDirection }] as unknown as ReturnType<typeof getLocales>;

const ENGLISH_PHONE = phone('en', 'en-GB', 'ltr');
let spies: jest.SpyInstance[] = [];

beforeEach(() => {
  deviceLocales.mockReturnValue(ENGLISH_PHONE);
  systemScheme.mockReturnValue('light');
  spies = [
    jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => undefined),
    jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => undefined),
  ];
});

afterEach(() => spies.forEach((spy) => spy.mockRestore()));

const backgroundOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

describe('Urdu strings (MU-067)', () => {
  it('has an Urdu text for every English key, with the same placeholders', () => {
    expect(Object.keys(ur)).toEqual(Object.keys(en));
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(ur[key].trim()).not.toBe('');
      expect([key, placeholders(ur[key])]).toEqual([key, placeholders(en[key])]);
    }
  });

  it('t() follows the chosen language, with placeholders filled', () => {
    setLanguage('ur');
    expect(t('settings.title')).toBe(ur['settings.title']);
    expect(t('alerts.withCount', { count: 3 })).toContain('3');
    expect(formatDate('2026-03-01')).toBe('1 مارچ 2026');
    expect(formatMonth('2026-12-14')).toBe('دسمبر 2026');
    setLanguage('en');
    expect(formatDate('2026-03-01')).toBe('1 Mar 2026');
    expect(formatMonth('2026-12-14')).toBe('December 2026');
    expect(formatDate('2026-13-01')).toBe('2026-13-01');
  });

  it("'Phone setting' is Urdu only on a phone set to Urdu", () => {
    expect(resolveLanguage('system', 'ur')).toBe('ur');
    expect(resolveLanguage('system', 'ar')).toBe('en');
    expect(resolveLanguage('system', null)).toBe('en');
    expect(resolveLanguage('en', 'ur')).toBe('en');
    expect(resolveLanguage('ur', 'en')).toBe('ur');
  });
});

describe('choosing a language (MU-067)', () => {
  it('switches the app to Urdu, keeps the choice and turns on right to left', async () => {
    await openSignedIn('parent', '/', {});
    await openAccount('parent');
    const card = await screen.findByTestId('display-settings');
    await userEvent.setup().press(within(card).getByLabelText('اردو (Urdu)'));

    const title = await screen.findByText(ur['settings.title']);
    expect(StyleSheet.flatten(title.props.style).fontFamily).toBe('NotoNaskhArabic_700Bold');
    expect(getLanguage()).toBe('ur');
    expect(screen.getByText(ur['settings.restartForDirection'])).toBeOnTheScreen();
    expect(I18nManager.allowRTL).toHaveBeenCalledWith(true);
    expect(I18nManager.forceRTL).toHaveBeenCalledWith(true);
    expect(JSON.parse((await AsyncStorage.getItem(PREFERENCES_KEY))!)).toEqual({
      language: 'ur',
      theme: 'system',
    });
  });

  it('opens in the saved language', async () => {
    await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify({ language: 'ur' }));
    await openApp();
    expect(screen.getByText(ur['auth.loginId'])).toBeOnTheScreen();
  });

  it('follows a phone set to Urdu', async () => {
    deviceLocales.mockReturnValue(phone('ur', 'ur-PK', 'rtl'));
    await openApp();
    expect(screen.getByText(ur['auth.loginId'])).toBeOnTheScreen();
  });

  it('keeps English, left to right, on a phone set to Arabic', async () => {
    deviceLocales.mockReturnValue(phone('ar', 'ar-SA', 'rtl'));
    const isRtl = jest.replaceProperty(I18nManager, 'isRTL', true);
    try {
      await openApp();
      expect(screen.getByText(en['auth.loginId'])).toBeOnTheScreen();
      expect(I18nManager.forceRTL).toHaveBeenCalledWith(false);
    } finally {
      isRtl.restore();
    }
  });

  it('ignores a saved choice it does not know', async () => {
    await AsyncStorage.setItem(PREFERENCES_KEY, '{"language":"fr","theme":"neon"}');
    await openApp();
    expect(screen.getByText(en['auth.loginId'])).toBeOnTheScreen();
    expect(I18nManager.forceRTL).not.toHaveBeenCalled();
  });
});

describe('dark theme (MU-067)', () => {
  it('follows the phone, and can be chosen in the account section', async () => {
    systemScheme.mockReturnValue('dark');
    await openSignedIn('student', '/student/profile', {});
    await screen.findByTestId('display-settings');
    expect(backgroundOf('student-profile')).toBe(darkColors.background);

    await userEvent.setup().press(screen.getByLabelText('Light'));
    await waitFor(() => expect(backgroundOf('student-profile')).toBe(lightColors.background));
    expect(JSON.parse((await AsyncStorage.getItem(PREFERENCES_KEY))!).theme).toBe('light');
  });

  it('opens dark when chosen, whatever the phone says', async () => {
    await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify({ theme: 'dark' }));
    await openApp();
    expect(backgroundOf('login-screen')).toBe(darkColors.background);
  });
});

describe('themed components (MU-067)', () => {
  it('status chips take their colours from the theme', async () => {
    await render(
      <ThemeProvider scheme="dark">
        <StatusChip label="Done" tone="success" />
      </ThemeProvider>,
    );
    expect(backgroundOf('status-chip-success')).toBe(darkColors.successMuted);
    expect(StyleSheet.flatten(screen.getByText('Done').props.style).color).toBe(darkColors.success);
  });

  it('a PDF in Urdu is marked as Urdu, right to left', () => {
    setLanguage('ur');
    expect(studentReportHtml(studentReport, '2026-12-10')).toContain('<html lang="ur" dir="rtl">');
    setLanguage('en');
    expect(studentReportHtml(studentReport, '2026-12-10')).toContain('<html lang="en" dir="ltr">');
  });
});
