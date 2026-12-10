import { useColors } from '@/theme';

/** The header sits on the page (MU-072): no bar, a semibold title, an emerald back arrow. */
export function useHeaderOptions() {
  const colors = useColors();
  return {
    headerStyle: { backgroundColor: colors.header },
    headerTintColor: colors.primary,
    headerTitleStyle: { color: colors.onHeader, fontSize: 17, fontWeight: '600' },
    headerShadowVisible: false,
  } as const;
}
