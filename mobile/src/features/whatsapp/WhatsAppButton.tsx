import { useState } from 'react';
import { View } from 'react-native';

import { AppText, BrandLogo, Button, type ButtonVariant } from '@/components/ui';
import { useStudentParents } from '@/features/accounts/api';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { openWhatsApp, whatsappNumber } from './whatsapp';

type Props = {
  phone: string | null | undefined;
  /** Who the chat is with, for screen readers: "Message Aslam Khan on WhatsApp". */
  name: string;
  /** A ready message the Muallim can change in WhatsApp before sending. */
  message?: string;
  title?: string;
  variant?: ButtonVariant;
  testID?: string;
};

/** Opens a WhatsApp chat with a parent (MU-075). Nothing at all when there is no number. */
export function WhatsAppButton({
  phone,
  name,
  message,
  title,
  variant = 'secondary',
  testID,
}: Props) {
  const [failed, setFailed] = useState(false);
  if (!phone || !whatsappNumber(phone)) {
    return null;
  }
  return (
    <View style={{ gap: spacing.xs }}>
      <Button
        testID={testID}
        title={title ?? t('whatsapp.message')}
        accessibilityLabel={t('whatsapp.messageLabel', { name })}
        variant={variant}
        fullWidth
        leading={<BrandLogo brand="whatsapp" height={20} />}
        onPress={() => {
          setFailed(false);
          openWhatsApp(phone, message).catch(() => setFailed(true));
        }}
      />
      {failed ? (
        <AppText color="danger" role="alert">
          {t('whatsapp.failed')}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * One WhatsApp button per linked parent who has a usable number (MU-075), each with the
 * same ready message. Nothing when no parent has one.
 */
export function ParentsWhatsApp({
  studentId,
  title,
  message,
}: {
  studentId: string;
  /** The button's words for one parent, e.g. "Tell Aslam on WhatsApp". */
  title: (parentName: string) => string;
  message: string;
}) {
  const parents = useStudentParents(studentId);
  const reachable = (parents.data ?? []).filter((parent) => whatsappNumber(parent.phone));
  if (reachable.length === 0) {
    return null;
  }
  return (
    <View style={{ gap: spacing.sm }} testID="parents-whatsapp">
      {reachable.map((parent) => (
        <WhatsAppButton
          key={parent.id}
          phone={parent.phone}
          name={parent.full_name}
          title={title(parent.full_name.trim().split(/\s+/)[0] ?? parent.full_name)}
          message={message}
        />
      ))}
    </View>
  );
}
