import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  ChoiceChips,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  Screen,
  TextField,
  type Choice,
} from '@/components/ui';
import {
  flattenParents,
  useLinkParent,
  useParentList,
  useStudentParents,
} from '@/features/accounts/api';
import { RELATIONSHIPS, type Relationship } from '@/features/accounts/types';
import { t } from '@/i18n';
import { useDebounced } from '@/utils/useDebounced';

const RELATIONSHIP_CHOICES: Choice<Relationship>[] = RELATIONSHIPS.map((value) => ({
  value,
  label: t(`relationship.${value}`),
}));

/** Link a parent to this student (MU-014): pick the relationship, then the parent. */
export default function LinkParent() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('mother');
  const [error, setError] = useState<string | null>(null);
  const q = useDebounced(search);
  const parents = useParentList('active', q);
  const linked = useStudentParents(studentId);
  const link = useLinkParent(studentId);
  const linkedIds = new Set(linked.data?.map((parent) => parent.id));
  const candidates = flattenParents(parents.data).items.filter((p) => !linkedIds.has(p.id));

  return (
    <Screen testID="link-parent">
      <Stack.Screen options={{ title: t('student.linkParent') }} />
      <ChoiceChips
        label={t('relationship.label')}
        choices={RELATIONSHIP_CHOICES}
        value={relationship}
        onChange={setRelationship}
      />
      <TextField
        label={t('parents.search')}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {error ? (
        <AppText color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
      {parents.isPending ? <LoadingState /> : null}
      {parents.isError ? (
        <ErrorState message={parents.error.message} onRetry={() => void parents.refetch()} />
      ) : null}
      {parents.isSuccess && candidates.length === 0 ? (
        <EmptyState title={t('link.none.title')} message={t('link.none.message')} />
      ) : null}
      {candidates.map((parent) => (
        <ListRow
          icon="parents"
          key={parent.id}
          title={parent.full_name}
          subtitle={parent.login_id}
          onPress={() => {
            if (link.isPending) {
              return;
            }
            setError(null);
            link.mutate(
              { parent_id: parent.id, relationship },
              {
                onSuccess: () => router.back(),
                onError: (problem) =>
                  setError(isApiError(problem) ? problem.message : t('error.unexpected')),
              },
            );
          }}
        />
      ))}
      <Button
        title={t('parents.new')}
        icon="addPerson"
        variant="ghost"
        fullWidth
        onPress={() => router.push('/muallim/parents/new')}
      />
    </Screen>
  );
}
