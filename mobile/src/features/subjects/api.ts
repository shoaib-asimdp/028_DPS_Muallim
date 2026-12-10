import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';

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
  const { request } = useAuth();
  return useQuery({
    queryKey: subjectKeys.list(includeInactive),
    queryFn: ({ signal }) =>
      request<Subject[]>('GET', `/subjects${includeInactive ? '?include_inactive=true' : ''}`, {
        signal,
      }),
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
