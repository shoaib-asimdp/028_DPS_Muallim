import { useAuth } from '@/auth';
import { EmptyState, Screen } from '@/components/ui';
import { MistakeOverview } from '@/features/mistakes/MistakeOverview';
import { t } from '@/i18n';

/** Student Mistakes tab (MU-037): what to fix, and what is already corrected. */
export default function MistakesTab() {
  const { user } = useAuth();
  const studentId = user?.student_id ?? undefined;
  return (
    <Screen testID="student-mistakes">
      {studentId ? (
        <MistakeOverview studentId={studentId} emptyMessage={t('mistake.noneStudent')} />
      ) : (
        <EmptyState title={t('mistake.none')} message={t('lessons.noRecord')} />
      )}
    </Screen>
  );
}
