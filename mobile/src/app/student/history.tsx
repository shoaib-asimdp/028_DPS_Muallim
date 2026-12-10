import { Stack } from 'expo-router';
import { SectionList, StyleSheet } from 'react-native';

import { useAuth } from '@/auth';
import { AppText, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { flattenProgress, useProgressList } from '@/features/progress/api';
import { groupByMonth } from '@/features/progress/format';
import { ProgressCard } from '@/features/progress/ProgressCard';
import { t } from '@/i18n';
import { spacing, useThemedStyles, type Palette } from '@/theme';

const NO_FILTER = { subjectId: null, includeVoided: false };

/** Student History (MU-027): everything learned, by month, loading more on scroll. */
export default function History() {
  const styles = useThemedStyles(makeStyles);
  const { user } = useAuth();
  const lessons = useProgressList(user?.student_id ?? undefined, NO_FILTER);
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
    <Screen scroll={false} testID="student-history">
      <Stack.Screen options={{ title: t('history.screen') }} />
      <SectionList
        sections={groupByMonth(items)}
        keyExtractor={(entry) => entry.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled
        renderSectionHeader={({ section }) => (
          <AppText variant="subtitle" role="heading" style={styles.month}>
            {section.title}
          </AppText>
        )}
        renderItem={({ item }) => <ProgressCard entry={item} />}
        ListEmptyComponent={empty}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (lessons.hasNextPage && !lessons.isFetchingNextPage) {
            void lessons.fetchNextPage();
          }
        }}
        ListFooterComponent={lessons.isFetchingNextPage ? <LoadingState /> : undefined}
        refreshing={lessons.isRefetching && !lessons.isFetchingNextPage}
        onRefresh={() => void lessons.refetch()}
      />
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    list: { gap: spacing.sm, paddingBottom: spacing.xl },
    month: { backgroundColor: colors.background, paddingVertical: spacing.xs },
  });
