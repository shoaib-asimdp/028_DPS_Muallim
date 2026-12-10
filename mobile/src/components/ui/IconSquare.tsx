import { StyleSheet, View } from 'react-native';

import { useColors } from '@/theme';

import { Icon, type IconName } from './Icon';

/**
 * An icon in a soft rounded square (MU-074). One blue tint everywhere; `attention` turns
 * it red for something overdue (the words beside it say so too).
 */
export function IconSquare({
  name,
  size = 40,
  attention = false,
}: {
  name: IconName;
  size?: number;
  attention?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      testID={`square-${name}`}
      style={[
        styles.square,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: attention ? colors.dangerMuted : colors.primaryMuted,
        },
      ]}
    >
      <Icon name={name} size={size * 0.5} color={attention ? 'danger' : 'primary'} />
    </View>
  );
}

const styles = StyleSheet.create({
  square: { alignItems: 'center', justifyContent: 'center' },
});
