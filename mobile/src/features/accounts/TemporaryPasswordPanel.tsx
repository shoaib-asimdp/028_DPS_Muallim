import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { t } from '@/i18n';
import { radius, spacing, useThemedStyles, type Palette } from '@/theme';

type Props = {
  name: string;
  loginId: string;
  password: string;
  onDone: () => void;
};

/**
 * Shows a new temporary password once. It lives only in this screen's state: it is not
 * cached, stored or put in a URL, and the server never returns it again.
 */
export function TemporaryPasswordPanel({ name, loginId, password, onDone }: Props) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Card>
      <View testID="temporary-password-panel" style={styles.panel}>
        <AppText variant="subtitle">{t('account.temporary.title', { name })}</AppText>
        <AppText color="textMuted">{t('account.temporary.help')}</AppText>
        <View style={styles.box}>
          <AppText variant="caption" color="textMuted">
            {t('auth.loginId')}
          </AppText>
          <AppText selectable variant="subtitle">
            {loginId}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {t('account.temporary.password')}
          </AppText>
          <AppText selectable variant="title" testID="temporary-password">
            {password}
          </AppText>
        </View>
        <AppText color="warning" role="alert">
          {t('account.temporary.once')}
        </AppText>
        <Button title={t('account.temporary.done')} fullWidth onPress={onDone} />
      </View>
    </Card>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    panel: { gap: spacing.sm },
    box: {
      gap: spacing.xs,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
  });
