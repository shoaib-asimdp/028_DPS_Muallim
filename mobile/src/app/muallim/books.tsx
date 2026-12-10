import * as DocumentPicker from 'expo-document-picker';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
  TextField,
} from '@/components/ui';
import { useAddBookLink, useBooks, useUpdateBook, useUploadBook } from '@/features/books/api';
import { BOOK_MAX_BYTES, type Book } from '@/features/books/types';
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';
import { radius, spacing, useThemedStyles, type Palette } from '@/theme';

type Source = 'upload' | 'link';
type Picked = { uri: string; name: string };

function messageOf(error: unknown): string {
  if (isApiError(error)) {
    const detail = error.details[0]?.issue;
    return detail ? `${error.message} ${detail}` : error.message;
  }
  return t('error.unexpected');
}

function SubjectChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (subjectId: string) => void;
}) {
  const subjects = useSubjects(false);
  return (
    <ChoiceChips
      label={`${t('lesson.subject')} (${t('common.optional')})`}
      choices={[
        { value: '', label: t('books.noSubject') },
        ...(subjects.data ?? []).map((subject) => ({ value: subject.id, label: subject.name })),
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

function AddBook() {
  const upload = useUploadBook();
  const link = useAddBookLink();
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [source, setSource] = useState<Source>('upload');
  const [file, setFile] = useState<Picked | null>(null);
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const busy = upload.isPending || link.isPending;

  async function pick() {
    setMessage(null);
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) {
      return;
    }
    if (asset.size !== undefined && asset.size > BOOK_MAX_BYTES) {
      setMessage({ text: t('books.tooBig'), error: true });
      return;
    }
    setFile({ uri: asset.uri, name: asset.name });
    if (!title.trim()) {
      setTitle(asset.name.replace(/\.pdf$/i, ''));
    }
  }

  async function add() {
    setMessage(null);
    if (!title.trim()) {
      setMessage({ text: t('books.titleRequired'), error: true });
      return;
    }
    if (source === 'upload' && !file) {
      setMessage({ text: t('books.fileRequired'), error: true });
      return;
    }
    if (source === 'link' && !url.trim().startsWith('https://')) {
      setMessage({ text: t('books.linkRequired'), error: true });
      return;
    }
    const subject = subjectId || null;
    try {
      const book =
        source === 'upload' && file
          ? await upload.mutateAsync({ title: title.trim(), subjectId: subject, file })
          : await link.mutateAsync({ title: title.trim(), subjectId: subject, url: url.trim() });
      setTitle('');
      setFile(null);
      setUrl('');
      setMessage({
        text: t('books.added', { title: book.title, count: book.page_count }),
        error: false,
      });
    } catch (problem) {
      setMessage({ text: messageOf(problem), error: true });
    }
  }

  return (
    <Card>
      <AppText variant="subtitle">{t('books.add')}</AppText>
      <ChoiceChips
        label={t('books.from')}
        choices={[
          { value: 'upload' as const, label: t('books.fromPdf') },
          { value: 'link' as const, label: t('books.fromLink') },
        ]}
        value={source}
        onChange={setSource}
        disabled={busy}
      />
      {source === 'upload' ? (
        <>
          <Button
            title={file ? t('books.otherPdf') : t('books.choosePdf')}
            icon="pdf"
            variant="secondary"
            disabled={busy}
            onPress={() => void pick()}
          />
          {file ? <AppText color="textMuted">{file.name}</AppText> : null}
        </>
      ) : (
        <TextField
          label={t('books.link')}
          helperText={t('books.linkHelp')}
          value={url}
          onChangeText={setUrl}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={1000}
        />
      )}
      <TextField
        label={t('books.bookTitle')}
        value={title}
        onChangeText={setTitle}
        editable={!busy}
        maxLength={200}
      />
      <SubjectChips value={subjectId} onChange={setSubjectId} />
      {message ? (
        <AppText
          color={message.error ? 'danger' : 'success'}
          role={message.error ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
        >
          {message.text}
        </AppText>
      ) : null}
      <Button
        title={t('books.addButton')}
        icon="add"
        fullWidth
        loading={busy}
        onPress={() => void add()}
      />
    </Card>
  );
}

function BookRow({ book }: { book: Book }) {
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const update = useUpdateBook(book.id);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(book.title);
  const [subjectId, setSubjectId] = useState(book.subject?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  async function change(changes: Parameters<typeof update.mutateAsync>[0]) {
    setError(null);
    try {
      await update.mutateAsync(changes);
      setEditing(false);
    } catch (problem) {
      setError(messageOf(problem));
    }
  }

  return (
    <View style={styles.row} testID={`book-${book.title}`}>
      {editing ? (
        <>
          <TextField
            label={t('books.bookTitle')}
            value={title}
            onChangeText={setTitle}
            maxLength={200}
          />
          <SubjectChips value={subjectId} onChange={setSubjectId} />
          <View style={styles.actions}>
            <Button
              title={t('common.save')}
              icon="save"
              disabled={update.isPending || !title.trim()}
              onPress={() => void change({ title: title.trim(), subject_id: subjectId || null })}
            />
            <Button title={t('common.cancel')} variant="ghost" onPress={() => setEditing(false)} />
          </View>
        </>
      ) : (
        <>
          <AppText variant="subtitle">{book.title}</AppText>
          <AppText variant="bodySmall" color="textMuted">
            {[
              book.subject?.name ?? t('books.noSubject'),
              t('books.pageCount', { count: book.page_count }),
              book.source === 'link' ? t('books.fromLink') : t('books.fromPdf'),
            ].join(' · ')}
          </AppText>
          {book.archived_at ? <StatusChip label={t('books.archived')} tone="neutral" /> : null}
          <View style={styles.actions}>
            <Button
              title={t('books.read')}
              icon="books"
              variant="secondary"
              accessibilityLabel={`${t('books.read')}, ${book.title}`}
              onPress={() =>
                router.push({ pathname: '/book/[bookId]', params: { bookId: book.id } })
              }
            />
            <Button
              title={t('books.edit')}
              icon="edit"
              variant="ghost"
              accessibilityLabel={`${t('books.edit')}, ${book.title}`}
              onPress={() => setEditing(true)}
            />
            <Button
              title={book.archived_at ? t('books.restore') : t('books.archive')}
              icon={book.archived_at ? 'restore' : 'archive'}
              variant="ghost"
              accessibilityLabel={`${book.archived_at ? t('books.restore') : t('books.archive')}, ${book.title}`}
              disabled={update.isPending}
              onPress={() => void change({ archived: !book.archived_at })}
            />
          </View>
        </>
      )}
      {error ? (
        <AppText color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

/** Books the Muallim teaches from (MU-070): add a PDF or a link, rename, archive. */
export default function BooksScreen() {
  const books = useBooks({ includeArchived: true });
  return (
    <Screen testID="books-screen">
      <Stack.Screen options={{ title: t('books.title') }} />
      <AppText color="textMuted">{t('books.intro')}</AppText>
      <AddBook />
      {books.isPending ? <LoadingState /> : null}
      {books.isError ? (
        <ErrorState message={books.error.message} onRetry={() => void books.refetch()} />
      ) : null}
      {books.data && !books.data.length ? (
        <EmptyState title={t('books.none')} message={t('books.noneHelp')} />
      ) : null}
      {books.data?.map((book) => (
        <BookRow key={book.id} book={book} />
      ))}
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  });
