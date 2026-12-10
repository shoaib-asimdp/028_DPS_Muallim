import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import { AppText, BrandLogo, Button, Card } from '@/components/ui';
import { t } from '@/i18n';
import { spacing, useColors } from '@/theme';

import { useJoinClass, useMyInvitations } from './api';
import { PROVIDER_BRAND, providerName, timeOf } from './format';
import type { Invitation } from './types';

function ClassCard({ item }: { item: Invitation }) {
  const join = useJoinClass();
  const colors = useColors();
  const [error, setError] = useState<string | null>(null);
  return (
    <Card>
      <View style={styles.body} testID={`class-${item.student_id}`}>
        <AppText variant="subtitle">{t('meeting.now')}</AppText>
        <AppText>
          {t('meeting.invited', {
            name: item.student_name,
            provider: providerName(item.provider),
            time: timeOf(item.expires_at),
          })}
        </AppText>
        <Button
          title={t('meeting.join')}
          leading={
            <BrandLogo brand={PROVIDER_BRAND[item.provider]} height={18} color={colors.onPrimary} />
          }
          accessibilityLabel={t('meeting.joinLabel', { name: item.student_name })}
          fullWidth
          loading={join.isPending}
          onPress={() => {
            setError(null);
            join.mutate(item, {
              onError: (problem) =>
                setError(isApiError(problem) ? problem.message : t('meeting.openFailed')),
            });
          }}
        />
        {error ? (
          <AppText color="danger" role="alert">
            {error}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}

/** Open classes for this student, or a parent's children (MU-069): nothing when none. */
export function JoinClass() {
  const classes = useMyInvitations();
  if (!classes.data?.length) {
    return null;
  }
  return (
    <View style={styles.list} testID="join-class">
      {classes.data.map((item) => (
        <ClassCard key={item.id} item={item} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm },
  list: { gap: spacing.md },
});
