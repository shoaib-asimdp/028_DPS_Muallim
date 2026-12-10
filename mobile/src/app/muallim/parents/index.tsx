import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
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
import { flattenParents, useParentList } from '@/features/accounts/api';
import { accountStatus } from '@/features/accounts/status';
import type { Parent, ParentFilter } from '@/features/accounts/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { useDebounced } from '@/utils/useDebounced';

const FILTERS: Choice<ParentFilter>[] = [
  { value: 'active', label: t('parents.filter.active') },
  { value: 'inactive', label: t('parents.filter.inactive') },
  { value: 'all', label: t('parents.filter.all') },
];

function childrenLine(parent: Parent): string {
  return parent.children.length
    ? parent.children.map((child) => child.full_name).join(', ')
    : t('parents.noChildren');
}

/** Parent accounts (MU-013): search, filter, add. */
export default function ParentsScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ParentFilter>('active');
  const q = useDebounced(search);
  const query = useParentList(filter, q);
  const { items, total } = flattenParents(query.data);
  const narrowed = q.trim() !== '' || filter !== 'active';

  let body: React.JSX.Element | undefined;
  if (query.isPending) {
    body = <LoadingState />;
  } else if (query.isError) {
    body = <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  } else if (items.length === 0) {
    body = narrowed ? (
      <EmptyState title={t('parents.noMatches.title')} message={t('students.noMatches.message')} />
    ) : (
      <EmptyState title={t('parents.empty.title')} message={t('parents.empty.message')} />
    );
  }

  return (
    <Screen scroll={false} testID="parents-screen">
      <Stack.Screen options={{ title: t('parents.title') }} />
      <FlatList
        data={items}
        keyExtractor={(parent) => parent.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <Button
              title={t('parents.new')}
              icon="addPerson"
              fullWidth
              onPress={() => router.push('/muallim/parents/new')}
            />
            <TextField
              label={t('parents.search')}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            <ChoiceChips
              label={t('account.status')}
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
        }
        ListEmptyComponent={body}
        renderItem={({ item }) => {
          const status = accountStatus(item);
          return (
            <ListRow
              icon="parents"
              title={item.full_name}
              subtitle={`${item.login_id} · ${childrenLine(item)}`}
              accessory={<StatusChip label={status.label} tone={status.tone} />}
              onPress={() => router.push(`/muallim/parents/${item.id}`)}
            />
          );
        }}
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
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.md, marginBottom: spacing.sm },
  list: { gap: spacing.sm, paddingBottom: spacing.xl },
});
