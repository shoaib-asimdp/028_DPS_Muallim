import { useState } from 'react';
import { Modal } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorState, LoadingState } from '@/components/ui';
import { useProgressSummary } from '@/features/progress/api';
import { t } from '@/i18n';
import { useColors } from '@/theme';

import { useBook } from './api';
import { BookReader } from './BookReader';
import type { PageRange } from './types';

type Props = {
  bookId: string;
  /** The first page already in the form, if any. */
  current: number | null;
  /** Open after the student's latest lesson in this subject, when it was in this book. */
  lastOf?: { studentId: string; subjectId: string | null | undefined };
  accessibilityName?: string;
  disabled?: boolean;
  onPick: (range: PageRange) => void;
};

/** "Choose in the book": the book in pick mode, full screen (MU-070). */
export function BookPickerButton({
  bookId,
  current,
  lastOf,
  accessibilityName,
  disabled,
  onPick,
}: Props) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const book = useBook(open ? bookId : null);
  const summary = useProgressSummary(open && !current && lastOf ? lastOf.studentId : undefined);
  const latest = summary.data?.find((item) => item.subject.id === lastOf?.subjectId)?.latest;
  const waiting = open && !current && Boolean(lastOf) && summary.isPending;
  const last = latest?.book?.id === bookId ? (latest.page_to ?? latest.page_from) : null;
  const start = current ?? (last ? last + 1 : 1);
  const label = t('books.choose');

  return (
    <>
      <Button
        title={label}
        icon="books"
        variant="secondary"
        disabled={disabled}
        accessibilityLabel={accessibilityName ? `${label}, ${accessibilityName}` : label}
        onPress={() => setOpen(true)}
      />
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            {!open ? null : book.isError ? (
              <ErrorState message={book.error.message} onRetry={() => void book.refetch()} />
            ) : book.data && !waiting ? (
              <BookReader
                mode="pick"
                book={book.data}
                start={start}
                onCancel={() => setOpen(false)}
                onPick={(range) => {
                  setOpen(false);
                  onPick(range);
                }}
              />
            ) : (
              <LoadingState />
            )}
            {open && book.isError ? (
              <Button title={t('common.cancel')} variant="ghost" onPress={() => setOpen(false)} />
            ) : null}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
