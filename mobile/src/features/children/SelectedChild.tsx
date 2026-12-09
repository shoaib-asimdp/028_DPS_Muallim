import { useQuery } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useAuth, type AuthUser, type ChildSummary } from '@/auth';
import { getSecureItem, saveSecureItem } from '@/services/secureStorage';

/** Remembers which child a parent last chose, as `<parent id>:<child id>` (not a secret). */
export const SELECTED_CHILD_KEY = 'muallim.selected_child';

export const meKey = ['auth', 'me'] as const;

type SelectedChildValue = {
  children: ChildSummary[];
  selected: ChildSummary | null;
  select: (childId: string) => void;
  isLoading: boolean;
  refreshing: boolean;
  refresh: () => void;
};

const SelectedChildContext = createContext<SelectedChildValue | null>(null);

/**
 * A parent's linked children (from sign-in, refreshed from /auth/me on pull-to-refresh so
 * new links appear without signing in again) and the chosen child, which survives restarts. The choice only picks what to
 * show: the server still checks access on every request.
 */
export function SelectedChildProvider({ children: content }: { children: ReactNode }) {
  const { user, request } = useAuth();
  const me = useQuery({
    queryKey: meKey,
    queryFn: ({ signal }) => request<AuthUser>('GET', '/auth/me', { signal }),
    // Sign-in already returned the children; pull to refresh fetches newly linked ones.
    initialData: user ?? undefined,
  });
  const parentId = me.data?.id;
  const linked = useMemo(() => me.data?.children ?? [], [me.data]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    getSecureItem(SELECTED_CHILD_KEY)
      .catch(() => null)
      .then((stored) => {
        if (cancelled) {
          return;
        }
        const [owner, childId] = stored?.split(':') ?? [];
        setRemembered(owner === parentId && childId ? childId : null);
      });
    return () => {
      cancelled = true;
    };
  }, [parentId]);

  const select = useCallback(
    (childId: string) => {
      setChosen(childId);
      if (parentId) {
        void saveSecureItem(SELECTED_CHILD_KEY, `${parentId}:${childId}`).catch(() => undefined);
      }
    },
    [parentId],
  );

  const value = useMemo<SelectedChildValue>(() => {
    const wanted = chosen ?? remembered;
    const selected = linked.find((child) => child.id === wanted) ?? linked[0] ?? null;
    return {
      children: linked,
      selected,
      select,
      isLoading: remembered === undefined,
      refreshing: me.isRefetching,
      refresh: () => void me.refetch(),
    };
  }, [chosen, remembered, linked, select, me]);

  return <SelectedChildContext.Provider value={value}>{content}</SelectedChildContext.Provider>;
}

export function useSelectedChild(): SelectedChildValue {
  const value = useContext(SelectedChildContext);
  if (!value) {
    throw new Error('useSelectedChild must be used inside SelectedChildProvider');
  }
  return value;
}
