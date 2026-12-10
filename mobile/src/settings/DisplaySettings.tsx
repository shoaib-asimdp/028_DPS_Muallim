import { StyleSheet, View } from 'react-native';

import { AppText, Card, ChoiceChips } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { usePreferences } from './PreferencesProvider';
import type { LanguageChoice, ThemeChoice } from './store';

/** Language and light or dark colours, in every account section (MU-067). */
export function DisplaySettings() {
  const { preferences, restartNeeded, chooseLanguage, chooseTheme } = usePreferences();
  return (
    <Card testID="display-settings">
      <View style={styles.body}>
        <AppText variant="subtitle">{t('settings.title')}</AppText>
        <ChoiceChips<LanguageChoice>
          label={t('settings.language')}
          choices={[
            { value: 'system', label: t('settings.language.system') },
            { value: 'en', label: t('settings.language.en') },
            { value: 'ur', label: t('settings.language.ur') },
          ]}
          value={preferences.language}
          onChange={chooseLanguage}
        />
        {restartNeeded ? (
          <AppText color="warning" accessibilityLiveRegion="polite">
            {t('settings.restartForDirection')}
          </AppText>
        ) : null}
        <ChoiceChips<ThemeChoice>
          label={t('settings.theme')}
          choices={[
            { value: 'system', label: t('settings.theme.system') },
            { value: 'light', label: t('settings.theme.light') },
            { value: 'dark', label: t('settings.theme.dark') },
          ]}
          value={preferences.theme}
          onChange={chooseTheme}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.sm } });
