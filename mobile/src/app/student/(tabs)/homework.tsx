import { useAuth } from '@/auth';
import { EmptyState, Screen } from '@/components/ui';
import { HomeworkOverview } from '@/features/homework/HomeworkOverview';
import { t } from '@/i18n';

/** Student Homework tab (MU-036): what to do and how past homework went. */
export default function HomeworkTab() {
  const { user } = useAuth();
  const studentId = user?.student_id ?? undefined;
  return (
    <Screen testID="student-homework">
      {studentId ? (
        <HomeworkOverview studentId={studentId} emptyMessage={t('homework.noneStudent')} />
      ) : (
        <EmptyState title={t('homework.none')} message={t('lessons.noRecord')} />
      )}
    </Screen>
  );
}
