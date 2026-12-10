import { useRouter } from 'expo-router';

import {
  AppText,
  Button,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
} from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { Greeting } from '@/features/dashboard/Greeting';
import { useChildDashboard } from '@/features/dashboard/api';
import { ChildOverview } from '@/features/dashboard/ChildOverview';
import { JoinClass } from '@/features/meetings/JoinClass';
import { STATUS_TONE, statusLabel } from '@/features/students/status';
import { t } from '@/i18n';

/** Parent home (MU-018, MU-059): the chosen child's picture, with a switcher for several. */
export default function ParentHome() {
  const { children, selected, select, isLoading, refreshing, refresh } = useSelectedChild();
  const router = useRouter();
  const dashboard = useChildDashboard(selected?.id, Boolean(selected));
  const data = dashboard.data?.student.id === selected?.id ? dashboard.data : undefined;

  return (
    <Screen
      testID="parent-home"
      refreshing={refreshing || dashboard.isRefetching}
      onRefresh={() => {
        refresh();
        void dashboard.refetch();
      }}
    >
      <Greeting title="home.parent.title" />
      <JoinClass />
      {children.length === 0 && isLoading ? <LoadingState /> : null}
      {children.length === 0 && !isLoading ? (
        <EmptyState title={t('children.none.title')} message={t('children.none.message')} />
      ) : null}
      {children.length > 1 && selected ? (
        <ChoiceChips
          label={t('children.switch')}
          choices={children.map((child) => ({ value: child.id, label: child.full_name }))}
          value={selected.id}
          onChange={select}
        />
      ) : null}
      {selected ? (
        <>
          <AppText variant="subtitle" testID="selected-child">
            {selected.full_name}
          </AppText>
          {selected.status !== 'active' ? (
            <StatusChip label={statusLabel(selected.status)} tone={STATUS_TONE[selected.status]} />
          ) : null}
        </>
      ) : null}
      {selected && dashboard.isLoading ? <LoadingState /> : null}
      {selected && dashboard.isError && !data ? (
        <ErrorState onRetry={() => void dashboard.refetch()} />
      ) : null}
      {data ? <ChildOverview data={data} reader="parent" /> : null}
      {selected ? (
        <Button
          title={t('report.open')}
          variant="secondary"
          fullWidth
          onPress={() => router.push('/parent/report')}
        />
      ) : null}
    </Screen>
  );
}
