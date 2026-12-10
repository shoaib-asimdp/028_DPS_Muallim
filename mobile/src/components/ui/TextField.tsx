import { useId, type Ref } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import {
  layout,
  radius,
  spacing,
  textVariants,
  useColors,
  useThemedStyles,
  type Palette,
} from '@/theme';

import { AppText } from './AppText';

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  helperText?: string;
  /** Shown instead of the helper text and announced to screen readers. */
  error?: string;
  /** React 19 passes refs as a normal prop; used e.g. to move focus to the next field. */
  ref?: Ref<TextInputInstance>;
};

/** Labelled text input with optional helper text and an error message. */
export function TextField({
  label,
  helperText,
  error,
  editable = true,
  ref,
  accessibilityLabel,
  ...rest
}: TextFieldProps) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const labelId = useId();
  const message = error ?? helperText;
  return (
    <View style={styles.container}>
      <AppText variant="label" nativeID={labelId}>
        {label}
      </AppText>
      <TextInput
        ref={ref}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityLabelledBy={accessibilityLabel ? undefined : labelId}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          error ? styles.inputError : null,
          !editable && styles.inputDisabled,
        ]}
        {...rest}
      />
      {message ? (
        <AppText
          variant="caption"
          color={error ? 'danger' : 'textMuted'}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          role={error ? 'alert' : undefined}
        >
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { gap: spacing.xs, alignSelf: 'stretch' },
    input: {
      ...textVariants.body,
      color: colors.text,
      minHeight: layout.minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.input,
      borderWidth: layout.borderWidth,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    inputError: { borderColor: colors.danger, borderWidth: 2 },
    inputDisabled: { backgroundColor: colors.secondaryMuted, color: colors.textMuted },
  });
