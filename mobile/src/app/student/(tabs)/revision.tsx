import { useAuth } from '@/auth';
import { EmptyState, Screen } from '@/components/ui';
import { RevisionOverview } from '@/features/revision/RevisionOverview';
import { t } from '@/i18n';

/** Student Revision tab (MU-038): what is coming up by date, and recent results. */
export default function RevisionTab() {
  const { user } = useAuth();
  const studentId = user?.student_id ?? undefined;
  return (
    <Screen testID="student-revision">
      {studentId ? (
        <RevisionOverview studentId={studentId} emptyMessage={t('revision.noneStudent')} />
      ) : (
        <EmptyState title={t('revision.none')} message={t('lessons.noRecord')} />
      )}
    </Screen>
  );
}
