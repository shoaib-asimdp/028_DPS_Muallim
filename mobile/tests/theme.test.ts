import {
  colors,
  darkColors,
  fontSize,
  fontWeight,
  layout,
  palettes,
  radius,
  spacing,
  textVariants,
  theme,
  urduTextVariants,
} from '@/theme';

/** WCAG 2.x relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('theme tokens', () => {
  it('exposes the documented palette as 6-digit hex colours', () => {
    expect(colors.primary).toBe('#2155D6');
    expect(colors.background).toBe('#F3F6FB');
    expect(colors.text).toBe('#0F172A');
    for (const value of Object.values(colors)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('uses a 4-point spacing scale in increasing order', () => {
    const values = Object.values(spacing);
    expect(values).toEqual([4, 8, 12, 16, 24, 32, 48]);
    values.forEach((value) => expect(value % 4).toBe(0));
  });

  it('defines radii, layout constants and a 44pt minimum touch target', () => {
    expect(radius).toEqual({ input: 10, card: 16, pill: 999 });
    expect(layout.minTouchTarget).toBeGreaterThanOrEqual(44);
    expect(layout.screenPadding).toBe(spacing.lg);
  });

  it('defines every text variant with a line height above its font size', () => {
    expect(fontSize).toMatchObject({ caption: 12, body: 16, title: 22, display: 28 });
    expect(fontWeight).toEqual({ regular: '400', semibold: '600', bold: '700' });
    for (const style of Object.values(textVariants)) {
      expect(style.lineHeight).toBeGreaterThan(style.fontSize ?? 0);
    }
  });

  it('bundles all tokens in one theme object', () => {
    expect(theme.colors).toBe(colors);
    expect(theme.spacing).toBe(spacing);
  });

  it.each([
    ['text', 'background'],
    ['text', 'surface'],
    ['textMuted', 'background'],
    ['textMuted', 'surface'],
    ['onPrimary', 'primary'],
    ['onPrimary', 'danger'],
    ['primary', 'surface'],
    ['secondary', 'secondaryMuted'],
    ['success', 'successMuted'],
    ['warning', 'warningMuted'],
    ['danger', 'dangerMuted'],
    ['info', 'infoMuted'],
    ['danger', 'surface'],
    ['text', 'primaryMuted'],
    ['text', 'secondaryMuted'],
    ['textMuted', 'secondaryMuted'],
    // MU-072: the header on the page, the accent on cards and the page.
    ['onHeader', 'header'],
    // MU-074: the blue welcome card, at both ends of its gradient.
    ['onHero', 'hero'],
    ['onHero', 'heroEnd'],
    ['onHeroMuted', 'hero'],
    ['onHeroMuted', 'heroEnd'],
    ['primary', 'primaryMuted'],
    ['accent', 'surface'],
    ['primary', 'background'],
  ] as const)('%s on %s meets WCAG AA contrast (4.5:1) in both themes', (fg, bg) => {
    for (const palette of Object.values(palettes)) {
      expect(contrast(palette[fg], palette[bg])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('has a dark palette with every token, as 6-digit hex colours (MU-067)', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(colors).sort());
    for (const value of Object.values(darkColors)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(palettes).toEqual({ light: colors, dark: darkColors });
    expect(luminance(darkColors.background)).toBeLessThan(luminance(colors.background));
  });

  it('gives Urdu the bundled Naskh font with taller lines (MU-067)', () => {
    for (const [variant, style] of Object.entries(urduTextVariants)) {
      const base = textVariants[variant as keyof typeof textVariants];
      expect(style.lineHeight).toBeGreaterThan(base.lineHeight ?? 0);
      expect(style.fontFamily).toBe(
        Number(base.fontWeight) >= 600 ? 'NotoNaskhArabic_700Bold' : 'NotoNaskhArabic_400Regular',
      );
    }
  });
});
