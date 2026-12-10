import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Button, ChoiceChips, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { flattenMistakes, useMistakeList } from '@/features/mistakes/api';
import { MistakeRow } from '@/features/mistakes/MistakeCard';
import type { MistakeStatus } from '@/features/mistakes/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';

type Show = 'outstanding' | 'corrected' | 'all';
const STATUSES: Record<Show, MistakeStatus[]> = {
  outstanding: ['open', 'improving'],
  corrected: ['corrected'],
  all: [],
};

/** All of a student's mistakes (Muallim): to work on, corrected, optionally voided. */
export default function StudentMistakeList() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const [show, setShow] = useState<Show>('outstanding');
  const [includeVoided, setIncludeVoided] = useState(false);
  const mistakes = useMistakeList(studentId, { statuses: STATUSES[show], includeVoided });
  const { items } = flattenMistakes(mistakes.data);

  let empty: React.JSX.Element | undefined;
  if (mistakes.isPending) {
    empty = <LoadingState />;
  } else if (mistakes.isError) {
    empty = <ErrorState message={mistakes.error.message} onRetry={() => void mistakes.refetch()} />;
  } else {
    empty = <EmptyState title={t('mistake.none')} />;
  }

  return (
    <Screen scroll={false} testID="mistake-list">
      <Stack.Screen options={{ title: t('mistake.title') }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <ChoiceChips<Show>
              label={t('homework.show')}
              choices={[
                { value: 'outstanding', label: t('mistake.filter.outstanding') },
                { value: 'corrected', label: t('mistake.status.corrected') },
                { value: 'all', label: t('lessons.allSubjects') },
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
          <MistakeRow
            item={item}
            onPress={() => router.push(`/muallim/students/${studentId}/mistakes/${item.id}`)}
          />
        )}
        onEndReached={() => {
          if (mistakes.hasNextPage && !mistakes.isFetchingNextPage) {
            void mistakes.fetchNextPage();
          }
        }}
        ListFooterComponent={mistakes.isFetchingNextPage ? <LoadingState /> : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  list: { gap: spacing.sm, paddingBottom: spacing.xl },
});
