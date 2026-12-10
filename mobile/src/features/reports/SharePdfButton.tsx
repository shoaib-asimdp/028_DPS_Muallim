import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';

/**
 * Make a PDF of a report on the phone and open the share sheet (MU-066): save to Files,
 * print or send. Nothing goes to the server. On the web the browser's print dialog opens.
 */
export function SharePdfButton({ html, title }: { html: string; title: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const share = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
        return;
      }
      const { uri } = await Print.printToFileAsync({ html });
      if (!(await Sharing.isAvailableAsync())) {
        await Print.printAsync({ uri });
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: title,
      });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.body}>
      <Button
        title={t('report.pdf.share')}
        icon="share"
        variant="secondary"
        loading={busy}
        accessibilityHint={t('report.pdf.shareHint')}
        onPress={() => void share()}
      />
      {failed ? (
        <AppText color="danger" role="alert">
          {t('report.pdf.failed')}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.xs } });
