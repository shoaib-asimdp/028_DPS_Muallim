import { StyleSheet } from 'react-native';

import { spacing } from '@/theme';

/** Shared layout of the empty, error and loading states. */
export const stateStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
});
