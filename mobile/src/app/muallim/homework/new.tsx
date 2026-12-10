import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import { AppText, Button, Card, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useAssignToMany } from '@/features/homework/api';
import { emptyHomeworkForm } from '@/features/homework/form';
import { FormProblem, HomeworkForm } from '@/features/homework/HomeworkForm';
import { flattenPages, useStudentList } from '@/features/students/api';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';
import { layout, radius, spacing, useThemedStyles, type Palette } from '@/theme';
import { todayIso } from '@/utils/dates';

/** The same homework for several students at once (MU-028). */
export default function AssignToMany() {
  const styles = useThemedStyles(makeStyles);
  const leave = useLeave('/muallim/homework');
  const students = useStudentList('current', '');
  const assign = useAssignToMany();
  const [chosen, setChosen] = useState<string[]>([]);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [pickError, setPickError] = useState<string | null>(null);
  const { items } = flattenPages(students.data);
  const active = items.filter((student) => student.status === 'active');

  function toggle(id: string) {
    setChosen((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  }

  return (
    <Screen testID="assign-many">
      <Stack.Screen options={{ title: t('homework.assignMany') }} />
      <Card>
        <AppText variant="subtitle">{t('homework.chooseStudents')}</AppText>
        {students.isPending ? <LoadingState /> : null}
        {students.isError ? (
          <ErrorState message={students.error.message} onRetry={() => void students.refetch()} />
        ) : null}
        <Button
          title={t('homework.chooseAll', { count: active.length })}
          variant="ghost"
          onPress={() => setChosen(active.map((student) => student.id))}
        />
        {active.map((student) => {
          const selected = chosen.includes(student.id);
          return (
            <View key={student.id}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={student.full_name}
                onPress={() => toggle(student.id)}
                style={[styles.option, selected ? styles.selected : null]}
              >
                <AppText>{`${selected ? '☑' : '☐'} ${student.full_name}`}</AppText>
              </Pressable>
              {problems[student.id] ? (
                <AppText variant="caption" color="danger" role="alert">
                  {problems[student.id]}
                </AppText>
              ) : null}
            </View>
          );
        })}
        {students.hasNextPage ? (
          <Button
            title={t('common.loadMore')}
            variant="secondary"
            loading={students.isFetchingNextPage}
            onPress={() => void students.fetchNextPage()}
          />
        ) : null}
        <AppText color={pickError ? 'danger' : 'textMuted'} role={pickError ? 'alert' : undefined}>
          {pickError ?? t('homework.chosen', { count: chosen.length })}
        </AppText>
      </Card>
      <HomeworkForm
        initial={emptyHomeworkForm(todayIso())}
        submitLabel={t('homework.assignToCount', { count: chosen.length })}
        onSubmit={async (input) => {
          setProblems({});
          if (!chosen.length) {
            setPickError(t('homework.chooseAtLeastOne'));
            throw new FormProblem(t('homework.chooseAtLeastOne'));
          }
          setPickError(null);
          try {
            await assign.mutateAsync({ ...input, student_ids: chosen });
          } catch (error) {
            if (isApiError(error)) {
              const byStudent: Record<string, string> = {};
              for (const { field, issue } of error.details) {
                const match = /^student_ids\.(\d+)$/.exec(field);
                const id = match ? chosen[Number(match[1])] : undefined;
                if (id) {
                  byStudent[id] ??= issue;
                }
              }
              setProblems(byStudent);
            }
            throw error;
          }
          leave();
        }}
        onCancel={() => leave()}
      />
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    option: {
      borderColor: colors.border,
      borderRadius: radius.input,
      borderWidth: 1,
      minHeight: layout.minTouchTarget,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
    },
    selected: { backgroundColor: colors.primaryMuted, borderColor: colors.primary },
  });
