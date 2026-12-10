import { ChoiceChips } from '@/components/ui';
import { t } from '@/i18n';

import type { Book, BookRef } from './types';

/** The Quran's pages, or one of the books (MU-070). '' stands for the Quran. */
export function BookChoice({
  books,
  value,
  kept,
  disabled,
  onChange,
}: {
  books: Book[];
  value: string | null;
  /** The lesson's own book, shown even when it has since been archived. */
  kept?: BookRef | null;
  disabled?: boolean;
  onChange: (bookId: string | null) => void;
}) {
  const choices = [
    { value: '', label: t('books.quranPages') },
    ...books.map((book) => ({ value: book.id, label: book.title })),
  ];
  if (kept && !books.some((book) => book.id === kept.id)) {
    choices.push({ value: kept.id, label: kept.title });
  }
  return (
    <ChoiceChips
      label={t('books.which')}
      choices={choices}
      value={value ?? ''}
      onChange={(id) => onChange(id || null)}
      disabled={disabled}
    />
  );
}

/** The book a subject's lessons usually use: its first book, if it has any. */
export function subjectBook(books: Book[] | undefined, subjectId: string): Book | undefined {
  return books?.find((book) => book.subject?.id === subjectId);
}
