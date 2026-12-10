import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  Screen,
  StatusChip,
} from '@/components/ui';
import { ManageAccess } from '@/features/accounts/ManageAccess';
import { useParent } from '@/features/accounts/api';
import { accountStatus } from '@/features/accounts/status';
import { statusLabel } from '@/features/students/status';
import { WhatsAppButton } from '@/features/whatsapp/WhatsAppButton';
import { t } from '@/i18n';
import { spacing } from '@/theme';

/** A parent's account (MU-013, MU-016): details, children, reset, switch off. */
export default function ParentScreen() {
  const { parentId } = useLocalSearchParams<{ parentId: string }>();
  const router = useRouter();
  const parent = useParent(parentId);

  if (parent.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (parent.isError) {
    const missing = isApiError(parent.error) && parent.error.status === 404;
    return (
      <Screen>
        {missing ? (
          <EmptyState title={t('parent.notFound')} />
        ) : (
          <ErrorState message={parent.error.message} onRetry={() => void parent.refetch()} />
        )}
      </Screen>
    );
  }

  const data = parent.data;
  const status = accountStatus(data);
  return (
    <Screen testID="parent-detail">
      <Stack.Screen options={{ title: data.full_name }} />
      <Card>
        <AppText variant="title">{data.full_name}</AppText>
        <StatusChip label={status.label} tone={status.tone} />
        <View style={styles.field}>
          <AppText variant="caption" color="textMuted">
            {t('auth.loginId')}
          </AppText>
          <AppText selectable>{data.login_id}</AppText>
        </View>
        {data.phone ? (
          <View style={styles.field}>
            <AppText variant="caption" color="textMuted">
              {t('parent.phone')}
            </AppText>
            <AppText selectable>{data.phone}</AppText>
          </View>
        ) : null}
        <WhatsAppButton phone={data.phone} name={data.full_name} />
      </Card>
      <Button
        title={t('common.edit')}
        variant="secondary"
        fullWidth
        onPress={() => router.push(`/muallim/parents/${data.id}/edit`)}
      />
      <AppText variant="subtitle">{t('parent.children')}</AppText>
      {data.children.length === 0 ? (
        <AppText color="textMuted">{t('parent.children.none')}</AppText>
      ) : (
        data.children.map((child) => (
          <ListRow
            key={child.id}
            title={child.full_name}
            subtitle={`${t(`relationship.${child.relationship}`)} · ${statusLabel(child.status)}`}
            onPress={() => router.push(`/muallim/students/${child.id}`)}
          />
        ))
      )}
      <AppText variant="subtitle">{t('account.access')}</AppText>
      <ManageAccess
        userId={data.id}
        name={data.full_name}
        loginId={data.login_id}
        isActive={data.is_active}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ field: { gap: spacing.xs } });
