import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Button, ChoiceChips, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { flattenHomework, useHomeworkList } from '@/features/homework/api';
import { HomeworkRow } from '@/features/homework/HomeworkCard';
import { REVIEW_STATUSES, type HomeworkStatus } from '@/features/homework/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';

type Show = 'all' | 'todo' | 'done';
const STATUSES: Record<Show, HomeworkStatus[]> = {
  all: [],
  todo: ['assigned'],
  done: REVIEW_STATUSES,
};

/** All of a student's homework (Muallim): to do or done, optionally with voided items. */
export default function StudentHomeworkList() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const [show, setShow] = useState<Show>('all');
  const [includeVoided, setIncludeVoided] = useState(false);
  const homework = useHomeworkList(studentId, { statuses: STATUSES[show], includeVoided });
  const { items } = flattenHomework(homework.data);

  let empty: React.JSX.Element | undefined;
  if (homework.isPending) {
    empty = <LoadingState />;
  } else if (homework.isError) {
    empty = <ErrorState message={homework.error.message} onRetry={() => void homework.refetch()} />;
  } else {
    empty = <EmptyState title={t('homework.none')} />;
  }

  return (
    <Screen scroll={false} testID="homework-list">
      <Stack.Screen options={{ title: t('homework.title') }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <ChoiceChips<Show>
              label={t('homework.show')}
              choices={[
                { value: 'all', label: t('lessons.allSubjects') },
                { value: 'todo', label: t('homework.filter.todo') },
                { value: 'done', label: t('homework.filter.done') },
              ]}
              value={show}
              onChange={setShow}
            />
            <Button
              title={includeVoided ? t('lessons.hideVoided') : t('lessons.showVoided')}
              variant="ghost"
              onPress={() => setIncludeVoided((value) => !value)}
            />
          </View>
        }
        ListEmptyComponent={empty}
        renderItem={({ item }) => (
          <HomeworkRow
            item={item}
            onPress={() => router.push(`/muallim/students/${studentId}/homework/${item.id}`)}
          />
        )}
        onEndReached={() => {
          if (homework.hasNextPage && !homework.isFetchingNextPage) {
            void homework.fetchNextPage();
          }
        }}
        ListFooterComponent={homework.isFetchingNextPage ? <LoadingState /> : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  list: { gap: spacing.sm, paddingBottom: spacing.xl },
});
