import {
  AppText,
  Card,
  ChoiceChips,
  EmptyState,
  LoadingState,
  Screen,
  StatusChip,
} from '@/components/ui';
import { useSelectedChild } from '@/features/children/SelectedChild';
import { STATUS_TONE, statusLabel } from '@/features/students/status';
import { t } from '@/i18n';

/** Parent home (MU-018): the chosen child, with a switcher when there are several. */
export default function ParentHome() {
  const { children, selected, select, isLoading, refreshing, refresh } = useSelectedChild();

  return (
    <Screen testID="parent-home" refreshing={refreshing} onRefresh={refresh}>
      <AppText variant="title">{t('home.parent.title')}</AppText>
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
        <Card>
          <AppText variant="subtitle" testID="selected-child">
            {selected.full_name}
          </AppText>
          <StatusChip label={statusLabel(selected.status)} tone={STATUS_TONE[selected.status]} />
          <AppText color="textMuted">
            {t('children.comingSoon', { name: selected.full_name })}
          </AppText>
        </Card>
      ) : null}
    </Screen>
  );
}
