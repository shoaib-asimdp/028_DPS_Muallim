import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Button, ChoiceChips, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { flattenProgress, useProgressList } from '@/features/progress/api';
import { ProgressRow } from '@/features/progress/ProgressCard';
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';
import { spacing } from '@/theme';

const ALL = 'all';

/** All of a student's lessons (Muallim): filter by subject, optionally show voided ones. */
export default function StudentProgress() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const subjects = useSubjects(false);
  const [subject, setSubject] = useState<string>(ALL);
  const [includeVoided, setIncludeVoided] = useState(false);
  const lessons = useProgressList(studentId, {
    subjectId: subject === ALL ? null : subject,
    includeVoided,
  });
  const { items } = flattenProgress(lessons.data);

  let empty: React.JSX.Element | undefined;
  if (lessons.isPending) {
    empty = <LoadingState />;
  } else if (lessons.isError) {
    empty = <ErrorState message={lessons.error.message} onRetry={() => void lessons.refetch()} />;
  } else {
    empty = <EmptyState title={t('lessons.none')} />;
  }

  return (
    <Screen scroll={false} testID="student-progress">
      <Stack.Screen options={{ title: t('lessons.title') }} />
      <FlatList
        data={items}
        keyExtractor={(entry) => entry.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <Button
              title={t('lessons.record')}
              icon="add"
              fullWidth
              onPress={() => router.push(`/muallim/students/${studentId}/progress/new`)}
            />
            <ChoiceChips
              label={t('lesson.subject')}
              choices={[
                { value: ALL, label: t('lessons.allSubjects') },
                ...(subjects.data ?? []).map((s) => ({ value: s.id, label: s.name })),
              ]}
              value={subject}
              onChange={setSubject}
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
          <ProgressRow
            entry={item}
            onPress={() => router.push(`/muallim/students/${studentId}/progress/${item.id}`)}
          />
        )}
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
