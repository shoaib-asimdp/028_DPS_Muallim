import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';

import { useAuth } from '@/auth';
import { getConfig } from '@/config';

import type { Book, BookPages } from './types';

export const bookKeys = {
  all: ['books'] as const,
  list: (subjectId: string | null, includeArchived: boolean) =>
    ['books', 'list', subjectId, includeArchived] as const,
  detail: (id: string) => ['books', 'detail', id] as const,
};

/** Books by title: all, or one subject's. Archived ones only for the Muallim on request. */
export function useBooks({
  subjectId = null,
  includeArchived = false,
  enabled = true,
}: { subjectId?: string | null; includeArchived?: boolean; enabled?: boolean } = {}) {
  const { request } = useAuth();
  return useQuery({
    queryKey: bookKeys.list(subjectId, includeArchived),
    enabled,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (subjectId) params.set('subject_id', subjectId);
      if (includeArchived) params.set('include_archived', 'true');
      const query = params.toString();
      return request<Book[]>('GET', `/books${query ? `?${query}` : ''}`, { signal });
    },
  });
}

/** A book with its page sizes and page token (valid six hours; refreshed after five). */
export function useBook(id: string | null) {
  const { request } = useAuth();
  return useQuery({
    queryKey: bookKeys.detail(id ?? ''),
    enabled: Boolean(id),
    staleTime: 5 * 60 * 60 * 1000,
    queryFn: ({ signal }) => request<BookPages>('GET', `/books/${id}`, { signal }),
  });
}

/** Offered image widths, as the server makes them. */
const WIDTHS = [480, 720, 1080, 1440];

export function imageWidth(pixels: number): number {
  return WIDTHS.find((width) => width >= pixels) ?? WIDTHS[WIDTHS.length - 1];
}

/** The address of one page image (no account token: the book's page token is in it). */
export function pageUri(book: BookPages, page: number, pixels: number): string {
  const token = encodeURIComponent(book.page_token);
  return `${getConfig().apiUrl}/books/${book.id}/pages/${page}?t=${token}&w=${imageWidth(pixels)}`;
}

function useBookMutation<V>(
  run: (request: ReturnType<typeof useAuth>['request'], value: V) => Promise<Book>,
) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(request, value),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: bookKeys.all }),
  });
}

export type UploadInput = {
  title: string;
  subjectId: string | null;
  file: { uri: string; name: string };
};

/**
 * The picked PDF as a form part. Expo's fetch does not send React Native's
 * `{ uri, name, type }` parts; it sends parts that can give their `bytes()`, read here
 * from the file only when the request is sent.
 */
export function pdfPart(file: { uri: string; name: string }) {
  return {
    name: file.name,
    type: 'application/pdf',
    bytes: () => new File(file.uri).bytes(),
  } as unknown as Blob;
}

export function useUploadBook() {
  return useBookMutation<UploadInput>((request, { title, subjectId, file }) => {
    const form = new FormData();
    form.append('title', title);
    if (subjectId) {
      form.append('subject_id', subjectId);
    }
    form.append('file', pdfPart(file));
    return request<Book>('POST', '/books/upload', { body: form, timeoutMs: 180_000 });
  });
}

export function useAddBookLink() {
  return useBookMutation<{ title: string; subjectId: string | null; url: string }>(
    (request, { title, subjectId, url }) =>
      request<Book>('POST', '/books/link', {
        body: { title, subject_id: subjectId, url },
        timeoutMs: 60_000,
      }),
  );
}

export function useUpdateBook(id: string) {
  return useBookMutation<{ title?: string; subject_id?: string | null; archived?: boolean }>(
    (request, changes) => request<Book>('PATCH', `/books/${id}`, { body: changes }),
  );
}
