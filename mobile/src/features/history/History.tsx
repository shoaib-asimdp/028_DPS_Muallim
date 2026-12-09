import { useQuery } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { AppText, LoadingState } from '@/components/ui';
import type { AuditEntry } from '@/features/progress/types';
import { t, tOr } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate } from '@/utils/dates';

export const historyKey = (entityType: string, entityId: string) =>
  ['audit', entityType, entityId] as const;

/** "15 Mar 2026 · changed due date · Test Person". */
export function historyLine(row: AuditEntry): string {
  const when = formatDate(row.created_at.slice(0, 10));
  const fields = Object.keys(row.changes?.after ?? {});
  const what =
    row.action === 'update' && fields.length
      ? t('history.changed', { fields: fields.map((f) => tOr(`history.field.${f}`, f)).join(', ') })
      : tOr(`history.action.${row.action}`, row.action);
  return `${when} · ${what}${row.actor_name ? ` · ${row.actor_name}` : ''}`;
}

/** The audit trail of one record, newest first (Muallim only). */
export function History({ entityType, entityId }: { entityType: string; entityId: string }) {
  const { request } = useAuth();
  const history = useQuery({
    queryKey: historyKey(entityType, entityId),
    queryFn: ({ signal }) =>
      request<AuditEntry[]>('GET', `/audit-logs?entity_type=${entityType}&entity_id=${entityId}`, {
        signal,
      }),
  });
  return (
    <View style={styles.history}>
      <AppText variant="subtitle">{t('history.title')}</AppText>
      {history.isPending ? <LoadingState /> : null}
      {history.data?.map((row) => (
        <AppText key={row.id} variant="bodySmall" color="textMuted">
          {historyLine(row)}
        </AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ history: { gap: spacing.xs } });
