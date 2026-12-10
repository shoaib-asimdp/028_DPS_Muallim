import type { SubjectRef } from '@/features/progress/types';

export type BookRef = { id: string; title: string };

export type Book = {
  id: string;
  title: string;
  subject: SubjectRef | null;
  source: 'upload' | 'link';
  source_url: string | null;
  page_count: number;
  size_bytes: number;
  archived_at: string | null;
  created_at: string;
};

/** A book with what the reader needs: page sizes (PDF points) and a page-image token. */
export type BookPages = Book & {
  page_sizes: [number, number][];
  page_token: string;
  page_token_expires_at: string;
};

/** A picked page range in a book. */
export type PageRange = { from: number; to: number };

/** The largest PDF the server takes. */
export const BOOK_MAX_BYTES = 30 * 1024 * 1024;
