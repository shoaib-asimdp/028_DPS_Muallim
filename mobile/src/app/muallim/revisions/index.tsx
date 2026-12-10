import { Stack, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useRevisionDue } from '@/features/revision/api';
import { RevisionRow } from '@/features/revision/RevisionCard';
import type { RevisionDue } from '@/features/revision/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { todayIso } from '@/utils/dates';

/** Pending revision for today and overdue, across the class (Muallim, MU-032). */
export default function RevisionDueScreen() {
  const router = useRouter();
  const today = todayIso();
  const due = useRevisionDue(today);
  const overdue = (due.data ?? []).filter((item) => item.scheduled_for < today);
  const dueToday = (due.data ?? []).filter((item) => item.scheduled_for >= today);

  const rows = (items: RevisionDue[]) =>
    items.map((item) => (
      <RevisionRow
        key={item.id}
        item={item}
        prefix={item.student_name}
        onPress={() => router.push(`/muallim/students/${item.student_id}/revisions/${item.id}`)}
      />
    ));

  return (
    <Screen testID="revision-due">
      <Stack.Screen options={{ title: t('revision.dueTitle') }} />
      {due.isPending ? <LoadingState /> : null}
      {due.isError ? (
        <ErrorState message={due.error.message} onRetry={() => void due.refetch()} />
      ) : null}
      {due.data && !due.data.length ? (
        <EmptyState title={t('revision.nothingDue')} message={t('revision.nothingDueHelp')} />
      ) : null}
      {overdue.length ? (
        <View style={styles.section}>
          <AppText variant="subtitle" role="heading">
            {t('revision.overdueCount', { count: overdue.length })}
          </AppText>
          {rows(overdue)}
        </View>
      ) : null}
      {dueToday.length ? (
        <View style={styles.section}>
          <AppText variant="subtitle" role="heading">
            {t('revision.dueTodayCount', { count: dueToday.length })}
          </AppText>
          {rows(dueToday)}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
