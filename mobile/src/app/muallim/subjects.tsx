import { Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
  TextField,
  type Choice,
} from '@/components/ui';
import {
  SUBJECT_KINDS,
  useCreateSubject,
  useSubjects,
  useUpdateSubject,
  type Subject,
  type SubjectChanges,
  type SubjectKind,
} from '@/features/subjects/api';
import { t } from '@/i18n';
import { radius, spacing, useThemedStyles, type Palette } from '@/theme';

const KIND_CHOICES: Choice<SubjectKind>[] = SUBJECT_KINDS.map((kind) => ({
  value: kind,
  label: t(`subjects.kind.${kind}`),
}));

function messageOf(error: unknown): string {
  return isApiError(error) ? error.message : t('error.unexpected');
}

function SubjectRow({
  subject,
  previous,
  next,
  busy,
  onChange,
}: {
  subject: Subject;
  previous?: Subject;
  next?: Subject;
  busy: boolean;
  onChange: (changes: { id: string; changes: SubjectChanges }[]) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(subject.name);

  // Swapping sort orders moves a subject one place; equal orders get distinct ones.
  function swapWith(other: Subject, direction: -1 | 1) {
    const mine = other.sort_order;
    const theirs = subject.sort_order === other.sort_order ? mine - direction : subject.sort_order;
    onChange([
      { id: subject.id, changes: { sort_order: Math.max(0, mine) } },
      { id: other.id, changes: { sort_order: Math.max(0, theirs) } },
    ]);
  }

  return (
    <View style={styles.row} testID={`subject-${subject.name}`}>
      {renaming ? (
        <View style={styles.rename}>
          <TextField
            label={t('subjects.name')}
            value={name}
            onChangeText={setName}
            maxLength={80}
          />
          <View style={styles.actions}>
            <Button
              title={t('common.save')}
              icon="save"
              disabled={busy || !name.trim()}
              onPress={() => {
                onChange([{ id: subject.id, changes: { name: name.trim() } }]);
                setRenaming(false);
              }}
            />
            <Button
              title={t('common.cancel')}
              variant="ghost"
              onPress={() => {
                setName(subject.name);
                setRenaming(false);
              }}
            />
          </View>
        </View>
      ) : (
        <>
          <View style={styles.title}>
            <AppText variant="subtitle">{subject.name}</AppText>
            <AppText variant="bodySmall" color="textMuted">
              {t(`subjects.kind.${subject.kind}`)}
            </AppText>
            {subject.is_active ? null : (
              <StatusChip label={t('subjects.inactive')} tone="neutral" />
            )}
          </View>
          <View style={styles.actions}>
            <Button
              title="↑"
              variant="secondary"
              accessibilityLabel={t('subjects.moveUp', { name: subject.name })}
              disabled={busy || !previous}
              onPress={() => previous && swapWith(previous, -1)}
            />
            <Button
              title="↓"
              variant="secondary"
              accessibilityLabel={t('subjects.moveDown', { name: subject.name })}
              disabled={busy || !next}
              onPress={() => next && swapWith(next, 1)}
            />
            <Button
              title={t('subjects.rename')}
              icon="edit"
              variant="ghost"
              disabled={busy}
              onPress={() => setRenaming(true)}
            />
            <Button
              title={subject.is_active ? t('subjects.deactivate') : t('subjects.activate')}
              variant="ghost"
              disabled={busy}
              onPress={() =>
                onChange([{ id: subject.id, changes: { is_active: !subject.is_active } }])
              }
            />
          </View>
        </>
      )}
    </View>
  );
}

/** Subjects the Muallim teaches (MU-017): add, rename, reorder, deactivate. No delete. */
export default function SubjectsScreen() {
  const subjects = useSubjects(true);
  const create = useCreateSubject();
  const update = useUpdateSubject();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<SubjectKind>('other');
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  async function add() {
    setError(null);
    if (!name.trim()) {
      setError(t('subjects.nameRequired'));
      return;
    }
    try {
      await create.mutateAsync({ name: name.trim(), kind });
      setName('');
      setKind('other');
    } catch (problem) {
      setError(messageOf(problem));
    }
  }

  async function applyChanges(changes: { id: string; changes: SubjectChanges }[]) {
    setError(null);
    setUpdating(true);
    try {
      for (const change of changes) {
        await update.mutateAsync(change);
      }
    } catch (problem) {
      setError(messageOf(problem));
    } finally {
      setUpdating(false);
    }
  }

  const list = subjects.data ?? [];
  return (
    <Screen testID="subjects-screen">
      <Stack.Screen options={{ title: t('subjects.title') }} />
      <Card>
        <TextField
          label={t('subjects.name')}
          value={name}
          onChangeText={setName}
          maxLength={80}
          autoCapitalize="words"
        />
        <ChoiceChips
          label={t('subjects.kind')}
          choices={KIND_CHOICES}
          value={kind}
          onChange={setKind}
        />
        <Button
          title={t('subjects.add')}
          icon="add"
          fullWidth
          loading={create.isPending}
          onPress={() => void add()}
        />
      </Card>
      {error ? (
        <AppText color="danger" role="alert" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {subjects.isPending ? <LoadingState /> : null}
      {subjects.isError ? (
        <ErrorState message={subjects.error.message} onRetry={() => void subjects.refetch()} />
      ) : null}
      {list.map((subject, index) => (
        <SubjectRow
          key={subject.id}
          subject={subject}
          previous={list[index - 1]}
          next={list[index + 1]}
          busy={updating}
          onChange={(changes) => void applyChanges(changes)}
        />
      ))}
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    title: { gap: spacing.xs },
    rename: { gap: spacing.sm },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  });
