import { View } from 'react-native';

import { AppText } from './AppText';
import { Button } from './Button';
import { type IconName } from './Icon';
import { IconBadge } from './IconBadge';
import { stateStyles } from './stateStyles';

export type EmptyStateProps = {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Defaults to an empty tray (MU-071). */
  icon?: IconName;
};

/** Shown when a list or screen has nothing to display yet. */
export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
  icon = 'inbox',
}: EmptyStateProps) {
  return (
    <View style={stateStyles.container}>
      <IconBadge name={icon} size={64} />
      <AppText variant="subtitle" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText color="textMuted" align="center">
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} variant="secondary" onPress={onAction} />
      ) : null}
    </View>
  );
}
