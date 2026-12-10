import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ChoiceChips, Screen } from '@/components/ui';
import { useScheduleRevision } from '@/features/revision/api';
import { emptyRevisionForm } from '@/features/revision/form';
import { PlanForm } from '@/features/revision/PlanForm';
import { RevisionForm } from '@/features/revision/RevisionForm';
import { useStudent } from '@/features/students/api';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';
import { todayIso } from '@/utils/dates';

type Way = 'one' | 'spread';

/** Schedule one revision, or spread a page range over several days (MU-032). */
export default function ScheduleRevision() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const leave = useLeave(`/muallim/students/${studentId}`);
  const student = useStudent(studentId);
  const schedule = useScheduleRevision(studentId);
  const [way, setWay] = useState<Way>('one');
  const today = todayIso();

  return (
    <Screen testID="schedule-revision">
      <Stack.Screen
        options={{
          title: student.data
            ? t('revision.scheduleFor', { name: student.data.full_name })
            : t('revision.schedule'),
        }}
      />
      <ChoiceChips<Way>
        label={t('revision.how')}
        choices={[
          { value: 'one', label: t('revision.one') },
          { value: 'spread', label: t('revision.spread') },
        ]}
        value={way}
        onChange={setWay}
      />
      {way === 'one' ? (
        <RevisionForm
          initial={emptyRevisionForm(today)}
          submitLabel={t('revision.schedule')}
          onSubmit={async (input) => {
            await schedule.mutateAsync([input]);
            leave();
          }}
          onCancel={leave}
        />
      ) : (
        <PlanForm
          startOn={today}
          onSubmit={async (items) => {
            await schedule.mutateAsync(items);
            leave();
          }}
          onCancel={leave}
        />
      )}
    </Screen>
  );
}
