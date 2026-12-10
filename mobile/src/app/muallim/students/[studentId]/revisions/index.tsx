import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { ChoiceChips, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { flattenRevision, useRevisionList } from '@/features/revision/api';
import { RevisionRow } from '@/features/revision/RevisionCard';
import type { RevisionFilter } from '@/features/revision/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';

type Show = 'upcoming' | 'results' | 'all';
const FILTERS: Record<Show, RevisionFilter> = {
  upcoming: { statuses: ['pending'], newestFirst: false },
  results: { statuses: ['done', 'missed', 'cancelled'], newestFirst: true },
  all: { statuses: [], newestFirst: true },
};

/** All of a student's revision (Muallim): upcoming, results, or everything. */
export default function StudentRevisionList() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const [show, setShow] = useState<Show>('upcoming');
  const revision = useRevisionList(studentId, FILTERS[show]);
  const { items } = flattenRevision(revision.data);

  let empty: React.JSX.Element;
  if (revision.isPending) {
    empty = <LoadingState />;
  } else if (revision.isError) {
    empty = <ErrorState message={revision.error.message} onRetry={() => void revision.refetch()} />;
  } else {
    empty = <EmptyState title={t('revision.none')} />;
  }

  return (
    <Screen scroll={false} testID="revision-list">
      <Stack.Screen options={{ title: t('revision.title') }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <ChoiceChips<Show>
              label={t('homework.show')}
              choices={[
                { value: 'upcoming', label: t('revision.filter.upcoming') },
                { value: 'results', label: t('revision.filter.results') },
                { value: 'all', label: t('revision.filter.all') },
              ]}
              value={show}
              onChange={setShow}
            />
          </View>
        }
        ListEmptyComponent={empty}
        renderItem={({ item }) => (
          <RevisionRow
            item={item}
            onPress={() => router.push(`/muallim/students/${studentId}/revisions/${item.id}`)}
          />
        )}
        onEndReached={() => {
          if (revision.hasNextPage && !revision.isFetchingNextPage) {
            void revision.fetchNextPage();
          }
        }}
        ListFooterComponent={revision.isFetchingNextPage ? <LoadingState /> : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  list: { gap: spacing.sm, paddingBottom: spacing.xl },
});
