import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, spacing, useColors } from '@/theme';

import { AppText } from './AppText';

type Props = {
  /** A small line above, e.g. "Muallim home". */
  eyebrow: string;
  /** The greeting, e.g. "Assalamu alaikum, Shoaib". */
  title: string;
  /** Today's date or a one-line summary. */
  subtitle?: string;
  /** Extra content inside the card, e.g. today's figures. */
  children?: ReactNode;
  /** Shown before the text, e.g. an Avatar. */
  leading?: ReactNode;
  testID?: string;
};

/** The blue welcome card at the top of each home screen (MU-074). */
export function HomeHero({
  eyebrow,
  title,
  subtitle,
  children,
  leading,
  testID = 'home-hero',
}: Props) {
  const colors = useColors();
  return (
    <LinearGradient
      testID={testID}
      colors={[colors.hero, colors.heroEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.top}>
        {leading}
        <View style={styles.text}>
          <AppText variant="label" style={[styles.eyebrow, { color: colors.onHeroMuted }]}>
            {eyebrow}
          </AppText>
          <AppText variant="title" role="heading" style={{ color: colors.onHero }}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="bodySmall" style={{ color: colors.onHeroMuted }}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>
      {children ? <View style={styles.extra}>{children}</View> : null}
    </LinearGradient>
  );
}

/** One figure in the welcome card: a big number over a short label. */
export function HeroFigure({ value, label }: { value: string | number; label: string }) {
  const colors = useColors();
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText variant="display" style={{ color: colors.onHero }}>
        {String(value)}
      </AppText>
      <AppText variant="caption" style={{ color: colors.onHeroMuted }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card + 4,
    padding: spacing.xl,
    gap: spacing.xs,
    overflow: 'hidden',
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  text: { flex: 1, gap: spacing.xs },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 1, fontSize: 12 },
  extra: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.35)',
  },
  figure: { flex: 1, gap: 0 },
});
