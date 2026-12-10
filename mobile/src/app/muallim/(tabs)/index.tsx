import { AppText, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useMuallimDashboard } from '@/features/dashboard/api';
import { MuallimOverview } from '@/features/dashboard/MuallimOverview';
import { t } from '@/i18n';

/** Muallim home (MU-059): today's work at a glance. */
export default function MuallimHome() {
  const { data, isLoading, isError, refetch, isRefetching } = useMuallimDashboard();
  return (
    <Screen
      testID="muallim-home"
      edges={['top', 'bottom', 'left', 'right']}
      refreshing={isRefetching}
      onRefresh={() => void refetch()}
    >
      <AppText variant="title">{t('home.muallim.title')}</AppText>
      {isLoading ? <LoadingState /> : null}
      {isError && !data ? <ErrorState onRetry={() => void refetch()} /> : null}
      {data ? <MuallimOverview data={data} /> : null}
    </Screen>
  );
}
