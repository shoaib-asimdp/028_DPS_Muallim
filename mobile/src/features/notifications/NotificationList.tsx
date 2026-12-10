import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  ListRow,
  type IconName,
  LoadingState,
  StatusChip,
} from '@/components/ui';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { formatDate, todayIso } from '@/utils/dates';

import {
  flattenNotifications,
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useUnreadCount,
} from './api';
import { notificationTarget } from './target';
import type { AppNotification, NotificationType } from './types';

type Props = {
  reader: 'parent' | 'student';
  /** Runs before the related screen opens (a parent switches to that child). */
  beforeOpen?: (item: AppNotification) => void;
};

/** Your notifications, newest first; tap one to read it and open its screen (MU-040). */

/** Each kind of notification's icon (MU-071). */
const NOTIFICATION_ICONS: Record<NotificationType, IconName> = {
  homework_assigned: 'homework',
  homework_reviewed: 'done',
  progress_recorded: 'lessons',
  mistake_recorded: 'mistakes',
  mistake_corrected: 'done',
  absence_recorded: 'attendance',
  revision_due: 'revision',
  meeting_invitation: 'video',
  general: 'alerts',
};
export function NotificationList({ reader, beforeOpen }: Props) {
  const router = useRouter();
  const list = useNotifications();
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const items = flattenNotifications(list.data);

  if (list.isPending) {
    return <LoadingState />;
  }
  if (list.isError) {
    return <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />;
  }
  if (!items.length) {
    return <EmptyState title={t('alerts.none')} message={t(`alerts.noneHelp.${reader}`)} />;
  }

  function open(item: AppNotification) {
    if (!item.read_at) {
      markRead.mutate(item.id);
    }
    const target = notificationTarget(reader, item);
    if (target) {
      beforeOpen?.(item);
      router.push(target);
    }
  }

  return (
    <View style={styles.list}>
      <View style={styles.header}>
        <AppText color="textMuted">
          {unread.data ? t('alerts.unreadCount', { count: unread.data }) : t('alerts.allRead')}
        </AppText>
        {unread.data ? (
          <Button
            title={t('alerts.markAll')}
            icon="done"
            variant="ghost"
            loading={markAll.isPending}
            onPress={() => markAll.mutate()}
          />
        ) : null}
      </View>
      {items.map((item) => (
        <ListRow
          key={item.id}
          testID={`notification-${item.id}`}
          icon={NOTIFICATION_ICONS[item.type]}
          title={item.title}
          subtitle={`${item.body} · ${formatDate(todayIso(new Date(item.created_at)))}`}
          accessory={item.read_at ? undefined : <StatusChip label={t('alerts.new')} tone="info" />}
          onPress={() => open(item)}
        />
      ))}
      {list.hasNextPage ? (
        <Button
          title={t('common.loadMore')}
          variant="secondary"
          loading={list.isFetchingNextPage}
          onPress={() => void list.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
});
