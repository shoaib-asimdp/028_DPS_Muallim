import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { palettes, type ColorScheme, type Palette } from './colors';

const SchemeContext = createContext<ColorScheme>('light');

/** Gives every screen the palette of the chosen theme (MU-067). */
export function ThemeProvider({ scheme, children }: { scheme: ColorScheme; children: ReactNode }) {
  return <SchemeContext.Provider value={scheme}>{children}</SchemeContext.Provider>;
}

export function useColorSchemeName(): ColorScheme {
  return useContext(SchemeContext);
}

export function useColors(): Palette {
  return palettes[useContext(SchemeContext)];
}

const cache = new WeakMap<(colors: Palette) => unknown, Map<ColorScheme, unknown>>();

/**
 * Styles built from the current palette: `const styles = useThemedStyles(makeStyles)` with a
 * module-level `makeStyles = (colors) => StyleSheet.create({...})`. Built once per theme.
 */
export function useThemedStyles<T>(make: (colors: Palette) => T): T {
  const scheme = useContext(SchemeContext);
  return useMemo(() => {
    let byScheme = cache.get(make);
    if (!byScheme) {
      byScheme = new Map();
      cache.set(make, byScheme);
    }
    if (!byScheme.has(scheme)) {
      byScheme.set(scheme, make(palettes[scheme]));
    }
    return byScheme.get(scheme) as T;
  }, [make, scheme]);
}
