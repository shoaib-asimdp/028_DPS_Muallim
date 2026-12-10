import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { layout, spacing, useColors, useThemedStyles, type Palette } from '@/theme';

export type ScreenProps = {
  children: ReactNode;
  /** Scrollable content (default). Use false for screens that manage their own list. */
  scroll?: boolean;
  /** Centre the content, e.g. for loading, empty and error screens. */
  centered?: boolean;
  /** Pull-to-refresh; only used when scroll is true. */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Safe-area edges to pad. Screens under a navigation header omit 'top'. */
  edges?: Edge[];
  testID?: string;
};

/** Screen container: safe area, background, padding, readable max width, optional scroll. */
export function Screen({
  children,
  scroll = true,
  centered = false,
  refreshing = false,
  onRefresh,
  edges = ['bottom', 'left', 'right'],
  testID,
}: ScreenProps) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const content = <View style={[styles.content, centered && styles.centered]}>{children}</View>;
  return (
    <SafeAreaView style={styles.root} edges={edges} testID={testID}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            ) : undefined
          }
        >
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    scrollContent: { flexGrow: 1 },
    content: {
      flexGrow: 1,
      width: '100%',
      maxWidth: layout.maxContentWidth,
      alignSelf: 'center',
      paddingHorizontal: layout.screenPadding,
      paddingVertical: spacing.lg,
      gap: spacing.lg,
    },
    centered: { justifyContent: 'center', alignItems: 'center' },
  });
