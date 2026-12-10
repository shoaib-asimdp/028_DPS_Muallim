import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useAuth } from '@/auth';
import { todayIso } from '@/utils/dates';

import type { ChildDashboard, MuallimDashboard } from './types';

/** Every dashboard; any saved change elsewhere marks them stale (see queryClient). */
export const DASHBOARD_KEY = ['dashboard'] as const;

function useDashboard<T>(studentId: string | undefined, enabled: boolean) {
  const { request } = useAuth();
  const on = todayIso();
  const query = useQuery({
    queryKey: [...DASHBOARD_KEY, studentId ?? 'self', on],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ on });
      if (studentId) {
        params.set('student_id', studentId);
      }
      return request<T>('GET', `/dashboard?${params}`, { signal });
    },
    enabled,
  });
  // Coming back to Home picks up what the Muallim recorded meanwhile (on another phone).
  const seen = useRef(false);
  const { isStale, refetch } = query;
  useFocusEffect(
    useCallback(() => {
      if (seen.current && isStale) {
        void refetch();
      }
      seen.current = true;
    }, [isStale, refetch]),
  );
  return query;
}

export function useMuallimDashboard() {
  return useDashboard<MuallimDashboard>(undefined, true);
}

/** A parent's chosen child (`studentId`), or the signed-in student themself. */
export function useChildDashboard(studentId?: string, enabled = true) {
  return useDashboard<ChildDashboard>(studentId, enabled);
}
