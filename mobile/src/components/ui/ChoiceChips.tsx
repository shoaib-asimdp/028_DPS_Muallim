import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { layout, radius, spacing, useThemedStyles, type Palette } from '@/theme';

import { AppText } from './AppText';

export type Choice<T extends string> = {
  value: T;
  label: string;
  /** Drawn before the label, e.g. a service's logo (MU-075). Such chips stay light when
   * chosen (a blue outline), so the logo keeps its own colour. */
  leading?: ReactNode;
};

type Props<T extends string> = {
  label: string;
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

/** Pick one of a few options (filters, kinds). Announced as a radio group. */
export function ChoiceChips<T extends string>({
  label,
  choices,
  value,
  onChange,
  disabled = false,
}: Props<T>) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
      {choices.map((choice) => {
        const selected = choice.value === value;
        const light = Boolean(choice.leading);
        return (
          <Pressable
            key={choice.value}
            accessibilityRole="radio"
            accessibilityLabel={choice.label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(choice.value)}
            style={[
              styles.chip,
              light && styles.withLeading,
              selected && (light ? styles.selectedLight : styles.selected),
            ]}
          >
            {choice.leading}
            <AppText
              variant="label"
              color={selected ? (light ? 'primary' : 'onPrimary') : 'secondary'}
            >
              {choice.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      minHeight: layout.minTouchTarget,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    selected: { backgroundColor: colors.primary, borderColor: colors.primary },
    withLeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    selectedLight: {
      backgroundColor: colors.primaryMuted,
      borderColor: colors.primary,
      borderWidth: 2,
    },
  });
