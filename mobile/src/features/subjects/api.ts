import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { withOfflineCopy } from '@/features/offline/copy';

export type SubjectKind = 'qaida' | 'nazra' | 'hifz' | 'tajweed' | 'dua' | 'arabic' | 'other';
export const SUBJECT_KINDS: SubjectKind[] = [
  'qaida',
  'nazra',
  'hifz',
  'tajweed',
  'dua',
  'arabic',
  'other',
];

export type Subject = {
  id: string;
  name: string;
  kind: SubjectKind;
  sort_order: number;
  is_active: boolean;
};

export type SubjectChanges = Partial<Pick<Subject, 'name' | 'kind' | 'sort_order' | 'is_active'>>;

const subjectKeys = {
  all: ['subjects'] as const,
  list: (includeInactive: boolean) => ['subjects', { includeInactive }] as const,
};

export function useSubjects(includeInactive = false) {
  const { request, user } = useAuth();
  const path = `/subjects${includeInactive ? '?include_inactive=true' : ''}`;
  return useQuery({
    queryKey: subjectKeys.list(includeInactive),
    // A copy is kept on the phone for the Today screen without a connection (MU-064).
    queryFn: ({ signal }) =>
      withOfflineCopy(user?.id, `subjects${includeInactive ? '-all' : ''}`, () =>
        request<Subject[]>('GET', path, { signal }),
      ),
  });
}

export function useCreateSubject() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; kind: SubjectKind }) =>
      request<Subject>('POST', '/subjects', { body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: subjectKeys.all }),
  });
}

export function useUpdateSubject() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: SubjectChanges }) =>
      request<Subject>('PATCH', `/subjects/${id}`, { body: changes }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: subjectKeys.all }),
  });
}
