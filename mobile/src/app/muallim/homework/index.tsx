import { Stack, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useHomeworkDue } from '@/features/homework/api';
import { dueState } from '@/features/homework/due';
import { HomeworkRow } from '@/features/homework/HomeworkCard';
import type { HomeworkDue } from '@/features/homework/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { todayIso } from '@/utils/dates';

/** Unreviewed homework due today or overdue, across the class (Muallim, MU-028). */
export default function HomeworkDueScreen() {
  const router = useRouter();
  const today = todayIso();
  const due = useHomeworkDue(today);
  const overdue = (due.data ?? []).filter((item) => dueState(item, today) === 'overdue');
  const dueToday = (due.data ?? []).filter((item) => dueState(item, today) === 'today');

  const rows = (items: HomeworkDue[]) =>
    items.map((item) => (
      <HomeworkRow
        key={item.id}
        item={item}
        prefix={item.student_name}
        onPress={() => router.push(`/muallim/students/${item.student_id}/homework/${item.id}`)}
      />
    ));

  return (
    <Screen testID="homework-due">
      <Stack.Screen options={{ title: t('homework.dueTitle') }} />
      <Button
        title={t('homework.assignMany')}
        icon="add"
        fullWidth
        onPress={() => router.push('/muallim/homework/new')}
      />
      {due.isPending ? <LoadingState /> : null}
      {due.isError ? (
        <ErrorState message={due.error.message} onRetry={() => void due.refetch()} />
      ) : null}
      {due.data && !due.data.length ? (
        <EmptyState title={t('homework.nothingDue')} message={t('homework.nothingDueHelp')} />
      ) : null}
      {overdue.length ? (
        <View style={styles.section}>
          <AppText variant="subtitle" role="heading">
            {t('homework.overdueCount', { count: overdue.length })}
          </AppText>
          {rows(overdue)}
        </View>
      ) : null}
      {dueToday.length ? (
        <View style={styles.section}>
          <AppText variant="subtitle" role="heading">
            {t('homework.dueTodayCount', { count: dueToday.length })}
          </AppText>
          {rows(dueToday)}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
