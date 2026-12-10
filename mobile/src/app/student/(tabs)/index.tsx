import { AppText, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useChildDashboard } from '@/features/dashboard/api';
import { ChildOverview } from '@/features/dashboard/ChildOverview';
import { t } from '@/i18n';

/** Student home (MU-059): their own lessons, homework, mistakes and revision. */
export default function StudentHome() {
  const { data, isLoading, isError, refetch, isRefetching } = useChildDashboard();
  return (
    <Screen testID="student-home" refreshing={isRefetching} onRefresh={() => void refetch()}>
      <AppText variant="title">{t('home.student.title')}</AppText>
      {isLoading ? <LoadingState /> : null}
      {isError && !data ? <ErrorState onRetry={() => void refetch()} /> : null}
      {data ? <ChildOverview data={data} reader="student" /> : null}
    </Screen>
  );
}
