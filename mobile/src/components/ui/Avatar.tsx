import { StyleSheet, View } from 'react-native';

import { useColorSchemeName } from '@/theme';

import { AppText } from './AppText';

/** "Aisha Khan" → "AK"; one word → its first letter. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 1);
  return letters.map((word) => Array.from(word)[0]?.toUpperCase() ?? '').join('');
}

/**
 * Soft hues for initials (MU-074), each with a text colour that reads on it (AA) in its
 * theme. A person keeps the same hue everywhere: it comes from their name.
 */
export const AVATAR_HUES = {
  light: [
    { background: '#E4ECFD', text: '#1D4ED8' },
    { background: '#E0F2F1', text: '#0F766E' },
    { background: '#EDE9FE', text: '#6D28D9' },
    { background: '#FEF3C7', text: '#92400E' },
    { background: '#FCE7F3', text: '#BE185D' },
    { background: '#E0F2FE', text: '#0369A1' },
    { background: '#DCFCE7', text: '#15803D' },
    { background: '#FFEDD5', text: '#C2410C' },
  ],
  dark: [
    { background: '#1B2B4D', text: '#A5C4FF' },
    { background: '#123634', text: '#7EE0D4' },
    { background: '#2C2350', text: '#C9B8FF' },
    { background: '#3B2A07', text: '#FCD679' },
    { background: '#47162F', text: '#F9A8D4' },
    { background: '#0E3046', text: '#93D3FB' },
    { background: '#123B24', text: '#86EFAC' },
    { background: '#431C0A', text: '#FDBA74' },
  ],
} as const;

/** FNV-1a over the name's characters, then mixed: an even spread of hues across a class. */
export function hueIndex(name: string): number {
  let hash = 0x811c9dc5;
  for (const char of name) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  // Final mix (MurmurHash3's fmix32), so the low bits used below are well spread.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  // `^` gives a signed number: back to unsigned, or the remainder could be negative.
  return (hash >>> 0) % AVATAR_HUES.light.length;
}

/** A person's initials in a coloured circle. Decorative: the name is beside it. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const hue = AVATAR_HUES[useColorSchemeName()][hueIndex(name)];
  return (
    <View
      testID="avatar"
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: hue.background },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <AppText variant="label" style={{ color: hue.text, fontSize: Math.round(size * 0.36) }}>
        {initials(name)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
});
