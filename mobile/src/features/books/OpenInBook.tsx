import { useRouter } from 'expo-router';

import { Button } from '@/components/ui';
import type { ProgressEntry } from '@/features/progress/types';
import { t } from '@/i18n';

/** "Open in the book" for a lesson recorded in a book's pages (MU-070); nothing otherwise. */
export function OpenInBook({
  entry,
}: {
  entry: Pick<ProgressEntry, 'book' | 'page_from' | 'page_to'>;
}) {
  const router = useRouter();
  if (!entry.book || !entry.page_from) {
    return null;
  }
  return (
    <Button
      title={t('books.open')}
      icon="books"
      variant="secondary"
      accessibilityLabel={`${t('books.open')}, ${entry.book.title}`}
      onPress={() =>
        router.push({
          pathname: '/book/[bookId]',
          params: {
            bookId: entry.book!.id,
            from: String(entry.page_from),
            to: String(entry.page_to ?? entry.page_from),
          },
        })
      }
    />
  );
}
