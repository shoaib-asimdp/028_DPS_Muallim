import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  ChoiceChips,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  Screen,
  StatusChip,
  TextField,
  type Choice,
} from '@/components/ui';
import { flattenPages, useStudentList } from '@/features/students/api';
import { STATUS_TONE, statusLabel } from '@/features/students/status';
import type { StudentFilter } from '@/features/students/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

const FILTERS: Choice<StudentFilter>[] = [
  { value: 'current', label: t('students.filter.current') },
  { value: 'paused', label: t('students.filter.paused') },
  { value: 'left', label: t('students.filter.left') },
  { value: 'all', label: t('students.filter.all') },
];

/** Waits until typing pauses, so each keystroke doesn't start a request. */
function useDebounced(value: string, delayMs = 300): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/** Students tab (MU-011): search, status filter, and a list that loads more as you scroll. */
export default function StudentsTab() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StudentFilter>('current');
  const q = useDebounced(search);
  const query = useStudentList(filter, q);
  const { items, total } = flattenPages(query.data);
  const narrowed = q.trim() !== '' || filter !== 'current';

  const header = (
    <View style={styles.header}>
      <Button
        title={t('students.new')}
        fullWidth
        onPress={() => router.push('/muallim/students/new')}
      />
      <TextField
        label={t('students.search')}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <ChoiceChips
        label={t('student.status')}
        choices={FILTERS}
        value={filter}
        onChange={setFilter}
      />
      {query.isSuccess && items.length > 0 ? (
        <AppText variant="caption" color="textMuted">
          {t('students.count', { shown: items.length, total })}
        </AppText>
      ) : null}
    </View>
  );

  let body: React.JSX.Element | undefined;
  if (query.isPending) {
    body = <LoadingState />;
  } else if (query.isError) {
    body = <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  } else if (items.length === 0) {
    body = narrowed ? (
      <EmptyState title={t('students.noMatches.title')} message={t('students.noMatches.message')} />
    ) : (
      <EmptyState
        title={t('students.empty.title')}
        message={t('students.empty.message')}
        actionLabel={t('students.new')}
        onAction={() => router.push('/muallim/students/new')}
      />
    );
  }

  return (
    <Screen scroll={false} testID="muallim-students">
      <FlatList
        data={items}
        keyExtractor={(student) => student.id}
        ListHeaderComponent={header}
        ListEmptyComponent={body}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <ListRow
            title={item.full_name}
            subtitle={t('student.enrolled', { date: formatDate(item.enrolled_on) })}
            accessory={
              <StatusChip label={statusLabel(item.status)} tone={STATUS_TONE[item.status]} />
            }
            onPress={() => router.push(`/muallim/students/${item.id}`)}
          />
        )}
        ListFooterComponent={
          query.hasNextPage ? (
            <Button
              title={t('common.loadMore')}
              variant="secondary"
              loading={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
            />
          ) : undefined
        }
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => void query.refetch()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.md, marginBottom: spacing.sm },
  list: { gap: spacing.sm, paddingBottom: spacing.xl },
});
