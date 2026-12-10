import { useColors } from '@/theme';

/** The brand header bar (MU-072): emerald with light title, back arrow and buttons. */
export function useHeaderOptions() {
  const colors = useColors();
  return {
    headerStyle: { backgroundColor: colors.header },
    headerTintColor: colors.onHeader,
    headerTitleStyle: { color: colors.onHeader },
    headerShadowVisible: false,
  } as const;
}
