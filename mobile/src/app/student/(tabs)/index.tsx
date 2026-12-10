import { useRouter } from 'expo-router';

import { Button, ErrorState, LoadingState, Screen } from '@/components/ui';
import { Greeting } from '@/features/dashboard/Greeting';
import { useChildDashboard } from '@/features/dashboard/api';
import { ChildOverview } from '@/features/dashboard/ChildOverview';
import { JoinClass } from '@/features/meetings/JoinClass';
import { t } from '@/i18n';

/** Student home (MU-059): their own lessons, homework, mistakes and revision. */
export default function StudentHome() {
  const { data, isLoading, isError, refetch, isRefetching } = useChildDashboard();
  const router = useRouter();
  return (
    <Screen testID="student-home" refreshing={isRefetching} onRefresh={() => void refetch()}>
      <Greeting title="home.student.title" />
      <JoinClass />
      {isLoading ? <LoadingState /> : null}
      {isError && !data ? <ErrorState onRetry={() => void refetch()} /> : null}
      {data ? <ChildOverview data={data} reader="student" /> : null}
      <Button
        title={t('report.open')}
        variant="secondary"
        fullWidth
        onPress={() => router.push('/student/report')}
      />
    </Screen>
  );
}
