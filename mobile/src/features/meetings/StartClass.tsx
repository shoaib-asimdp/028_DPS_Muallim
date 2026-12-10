import { ActivityIndicator, Alert, Pressable, StyleSheet } from 'react-native';

import { isApiError } from '@/api';
import { BrandLogo } from '@/components/ui';
import type { Student } from '@/features/students/types';
import { t } from '@/i18n';
import { layout, radius, useThemedStyles, type Palette } from '@/theme';

import { useStartClass, type StartResult } from './api';
import { PROVIDER_BRAND, providerName } from './format';

/** The class length used when starting from the student list. */
export const QUICK_START_MINUTES = 60;

function reason(problem: unknown): string {
  return isApiError(problem) ? problem.message : t('error.unexpected');
}

/** Words for a start that only half worked (the meeting opened, the invitation didn't). */
export function notInvitedText(result: StartResult, name: string): string | null {
  return result.invited
    ? null
    : t('meeting.startNotInvited', { name, reason: reason(result.problem) });
}

export function startFailedText(problem: unknown): string {
  return t('meeting.startFailed', { reason: reason(problem) });
}

/** Whether a student's row offers to start class: a saved link and not archived. */
export function startsClass(student: Student): boolean {
  return Boolean(student.meeting_provider) && student.status !== 'left';
}

/**
 * The meeting app's logo on a student's row (MU-076): one tap invites the student and
 * opens their own meeting. Only for students with a link who are not archived.
 */
export function StartClassLogo({ student }: { student: Student }) {
  const styles = useThemedStyles(makeStyles);
  const start = useStartClass(student.id);
  const provider = student.meeting_provider;
  if (!provider || !startsClass(student)) {
    return null;
  }
  return (
    <Pressable
      testID={`start-${student.id}`}
      accessibilityRole="button"
      accessibilityLabel={t('meeting.startFor', {
        provider: providerName(provider),
        name: student.full_name,
      })}
      accessibilityState={{ busy: start.isPending, disabled: start.isPending }}
      disabled={start.isPending}
      hitSlop={6}
      onPress={() =>
        start.mutate(QUICK_START_MINUTES, {
          onSuccess: (result) => {
            const text = notInvitedText(result, student.full_name);
            if (text) Alert.alert(student.full_name, text);
          },
          onError: (problem) => Alert.alert(student.full_name, startFailedText(problem)),
        })
      }
      style={({ pressed }) => [styles.logo, pressed && styles.pressed]}
    >
      {start.isPending ? (
        <ActivityIndicator />
      ) : (
        <BrandLogo brand={PROVIDER_BRAND[provider]} height={provider === 'zoom' ? 12 : 22} />
      )}
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    logo: {
      minWidth: layout.minTouchTarget,
      minHeight: layout.minTouchTarget,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.input,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    pressed: { backgroundColor: colors.secondaryMuted },
  });
