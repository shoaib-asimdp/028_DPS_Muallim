import { Stack, useLocalSearchParams } from 'expo-router';

import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useBook } from '@/features/books/api';
import { BookReader } from '@/features/books/BookReader';

function page(value: string | undefined): number | null {
  return value && /^\d+$/.test(value) ? Number(value) : null;
}

/** A book for anyone signed in, opened at a lesson with its pages highlighted (MU-070). */
export default function BookScreen() {
  const params = useLocalSearchParams<{ bookId: string; from?: string; to?: string }>();
  const book = useBook(params.bookId);
  const from = page(params.from);
  const to = page(params.to) ?? from;
  return (
    <Screen scroll={false} testID="book-screen">
      <Stack.Screen options={{ title: book.data?.title ?? '' }} />
      {book.isError ? (
        <ErrorState message={book.error.message} onRetry={() => void book.refetch()} />
      ) : book.data ? (
        <BookReader
          mode="read"
          book={book.data}
          start={from ?? 1}
          highlight={from && to ? { from, to: Math.max(from, to) } : null}
        />
      ) : (
        <LoadingState />
      )}
    </Screen>
  );
}
