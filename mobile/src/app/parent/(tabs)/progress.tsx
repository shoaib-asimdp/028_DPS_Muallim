import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { flattenProgress, useProgressList } from '@/features/progress/api';
import { ProgressCard } from '@/features/progress/ProgressCard';
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';
import { spacing } from '@/theme';

const ALL = 'all';

/** Parent Progress tab (MU-024): the selected child's lessons, newest first. */
export default function ProgressTab() {
  const { selected } = useSelectedChild();
  const subjects = useSubjects(false);
  const [subject, setSubject] = useState<string>(ALL);
  const lessons = useProgressList(selected?.id, {
    subjectId: subject === ALL ? null : subject,
    includeVoided: false,
  });
  const { items } = flattenProgress(lessons.data);

  if (!selected) {
    return (
      <Screen testID="parent-progress">
        <EmptyState title={t('children.none.title')} message={t('children.none.message')} />
      </Screen>
    );
  }

  let empty: React.JSX.Element | undefined;
  if (lessons.isPending) {
    empty = <LoadingState />;
  } else if (lessons.isError) {
    empty = <ErrorState message={lessons.error.message} onRetry={() => void lessons.refetch()} />;
  } else {
    empty = (
      <EmptyState
        title={t('lessons.none')}
        message={t('lessons.noneYet', { name: selected.full_name })}
      />
    );
  }

  return (
    <Screen scroll={false} testID="parent-progress">
      <FlatList
        data={items}
        keyExtractor={(entry) => entry.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText variant="title">{selected.full_name}</AppText>
            <ChoiceChips
              label={t('lesson.subject')}
              choices={[
                { value: ALL, label: t('lessons.allSubjects') },
                ...(subjects.data ?? []).map((s) => ({ value: s.id, label: s.name })),
              ]}
              value={subject}
              onChange={setSubject}
            />
          </View>
        }
        ListEmptyComponent={empty}
        renderItem={({ item }) => <ProgressCard entry={item} />}
        onEndReached={() => {
          if (lessons.hasNextPage && !lessons.isFetchingNextPage) {
            void lessons.fetchNextPage();
          }
        }}
        ListFooterComponent={
          lessons.hasNextPage ? (
            <Button
              title={t('common.loadMore')}
              variant="secondary"
              loading={lessons.isFetchingNextPage}
              onPress={() => void lessons.fetchNextPage()}
            />
          ) : undefined
        }
        refreshing={lessons.isRefetching && !lessons.isFetchingNextPage}
        onRefresh={() => void lessons.refetch()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.md, marginBottom: spacing.sm },
  list: { gap: spacing.sm, paddingBottom: spacing.xl },
});
