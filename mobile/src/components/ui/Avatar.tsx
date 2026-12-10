import { StyleSheet, View } from 'react-native';

import { useThemedStyles, type Palette } from '@/theme';

import { AppText } from './AppText';

/** "Aisha Khan" → "AK"; one word → its first letter. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 1);
  return letters.map((word) => Array.from(word)[0]?.toUpperCase() ?? '').join('');
}

/** A person's initials in a quiet circle (MU-072). Decorative: the name is beside it. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <AppText variant="label" color="primary">
        {initials(name)}
      </AppText>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    circle: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryMuted,
    },
  });
