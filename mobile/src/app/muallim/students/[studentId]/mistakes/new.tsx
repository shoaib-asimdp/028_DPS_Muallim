import { Stack, useLocalSearchParams } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useRecordMistake } from '@/features/mistakes/api';
import { emptyMistakeForm, mistakeFormFromLesson } from '@/features/mistakes/form';
import { MistakeForm } from '@/features/mistakes/MistakeForm';
import { useProgressEntry } from '@/features/progress/api';
import { useStudent } from '@/features/students/api';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';
import { todayIso } from '@/utils/dates';

/** Record a mistake (MU-030); from a lesson (`?entryId=`) it is linked and prefilled. */
export default function RecordMistake() {
  const { studentId, entryId } = useLocalSearchParams<{ studentId: string; entryId?: string }>();
  const leave = useLeave(`/muallim/students/${studentId}`);
  const student = useStudent(studentId);
  const lesson = useProgressEntry(studentId, entryId ?? '', Boolean(entryId));
  const record = useRecordMistake(studentId);

  let form: React.JSX.Element | null = null;
  if (entryId && lesson.isPending) {
    form = <LoadingState />;
  } else if (entryId && lesson.isError) {
    form = <ErrorState message={lesson.error.message} onRetry={() => void lesson.refetch()} />;
  } else {
    form = (
      <MistakeForm
        initial={
          entryId && lesson.data ? mistakeFormFromLesson(lesson.data) : emptyMistakeForm(todayIso())
        }
        submitLabel={t('mistake.record')}
        onSubmit={async (input) => {
          await record.mutateAsync(input);
          leave();
        }}
        onCancel={leave}
      />
    );
  }

  return (
    <Screen testID="record-mistake">
      <Stack.Screen
        options={{
          title: student.data
            ? t('mistake.recordFor', { name: student.data.full_name })
            : t('mistake.record'),
        }}
      />
      {form}
    </Screen>
  );
}
