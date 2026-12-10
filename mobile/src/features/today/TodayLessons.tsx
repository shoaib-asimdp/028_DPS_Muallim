import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import { useAuth } from '@/auth';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingState,
  TextField,
  type Choice,
} from '@/components/ui';
import { useClassAttendance } from '@/features/attendance/api';
import { isConnectionProblem } from '@/features/offline/copy';
import { pendingMarks } from '@/features/offline/outbox';
import { useOutbox } from '@/features/offline/OutboxProvider';
import { progressKeys, useSurahs } from '@/features/progress/api';
import {
  defaultMode,
  PORTION_MODES,
  type PortionMode,
  type ProgressFormErrors,
} from '@/features/progress/form';
import { SurahPicker } from '@/features/progress/SurahPicker';
import { ayahFields, pageFields, typedAyah } from '@/features/quran/fields';
import { QuranPickerButton } from '@/features/quran/QuranPickerButton';
import { useBooks } from '@/features/books/api';
import { BookChoice, subjectBook } from '@/features/books/BookChoice';
import { BookPickerButton } from '@/features/books/BookPickerButton';
import { LESSON_TYPES, type LessonType, type Surah } from '@/features/progress/types';
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';
import { spacing } from '@/theme';
import { newId } from '@/utils/uuid';

import { buildBulk, emptyRow, rowErrors, type BulkEntry, type LessonRow } from './lessons';

const TYPE_CHOICES = LESSON_TYPES.map((value) => ({ value, label: t(`lesson.type.${value}`) }));
const MODE_CHOICES = PORTION_MODES.map((value) => ({ value, label: t(`portion.mode.${value}`) }));
const RATING_CHOICES: Choice<LessonRow['rating']>[] = [
  { value: '', label: t('lesson.noRating') },
  ...(['1', '2', '3', '4', '5'] as const).map((value) => ({ value, label: value })),
];

function useBulkProgress() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entries: BulkEntry[]) =>
      request<{ items: unknown[] }>('POST', '/progress/bulk', { body: { entries } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: progressKeys.all }),
  });
}

type RowProps = {
  name: string;
  /** For the Quran reader: the student and the subject chosen above (MU-068). */
  studentId: string;
  subjectId: string;
  row: LessonRow;
  mode: PortionMode;
  /** The class's book in pages mode (MU-070). */
  bookId: string | null;
  surahs: Surah[];
  errors: ProgressFormErrors;
  onChange: (row: LessonRow) => void;
};

function StudentLessonRow({
  name,
  studentId,
  subjectId,
  row,
  mode,
  bookId,
  surahs,
  errors,
  onChange,
}: RowProps) {
  // Typing the ayahs again drops a "to surah" that came from the Quran reader.
  const set = <K extends keyof LessonRow>(field: K, value: LessonRow[K]) =>
    onChange({
      ...row,
      ...(field === 'surahFrom' || field === 'ayahFrom' || field === 'ayahTo'
        ? { surahTo: null }
        : {}),
      [field]: value,
    });
  const number = (
    label: string,
    field: 'ayahFrom' | 'ayahTo' | 'pageFrom' | 'pageTo' | 'bookLesson',
    error?: string,
  ) => (
    <View style={styles.half}>
      <TextField
        label={label}
        accessibilityLabel={`${label}, ${name}`}
        value={row[field]}
        onChangeText={(value) => set(field, value)}
        error={error}
        keyboardType="number-pad"
        maxLength={field === 'pageFrom' || field === 'pageTo' ? 4 : 3}
      />
    </View>
  );
  return (
    <View style={styles.row}>
      <AppText variant="subtitle">{name}</AppText>
      {mode === 'pages' && bookId ? (
        <BookPickerButton
          bookId={bookId}
          current={Number(row.pageFrom) || null}
          lastOf={{ studentId, subjectId }}
          accessibilityName={name}
          onPick={(range) =>
            onChange({ ...row, pageFrom: String(range.from), pageTo: String(range.to) })
          }
        />
      ) : mode === 'ayahs' || mode === 'pages' ? (
        <QuranPickerButton
          current={typedAyah(row)}
          lastOf={{ studentId, subjectId }}
          accessibilityName={name}
          onPick={(range) =>
            onChange({ ...row, ...(mode === 'pages' ? pageFields(range) : ayahFields(range)) })
          }
        />
      ) : null}
      {mode === 'ayahs' ? (
        <>
          <SurahPicker
            label={t('portion.surahFrom')}
            accessibilityName={`${t('portion.surahFrom')}, ${name}`}
            surahs={surahs}
            value={row.surahFrom}
            onChange={(id) => set('surahFrom', id)}
            error={errors.surah_from}
          />
          <View style={styles.pair}>
            {number(t('portion.ayahFrom'), 'ayahFrom', errors.ayah_from)}
            {number(t('portion.ayahTo'), 'ayahTo', errors.ayah_to)}
          </View>
          {row.surahTo ? (
            <AppText color="textMuted">
              {t('quran.untilSurah', {
                surah:
                  surahs.find((surah) => surah.id === row.surahTo)?.name_en ??
                  t('quran.surahNumber', { number: row.surahTo }),
                ayah: row.ayahTo,
              })}
            </AppText>
          ) : null}
        </>
      ) : null}
      {mode === 'pages' ? (
        <View style={styles.pair}>
          {number(t('portion.pageFrom'), 'pageFrom', errors.page_from ?? errors.book_id)}
          {number(t('portion.pageTo'), 'pageTo', errors.page_to)}
        </View>
      ) : null}
      {mode === 'lesson' ? (
        <View style={styles.pair}>
          {number(t('portion.bookLesson'), 'bookLesson', errors.book_lesson)}
        </View>
      ) : null}
      {mode === 'text' ? (
        <TextField
          label={t('portion.text')}
          accessibilityLabel={`${t('portion.text')}, ${name}`}
          value={row.portionText}
          onChangeText={(value) => set('portionText', value)}
          error={errors.portion_text}
          maxLength={300}
        />
      ) : null}
      <ChoiceChips
        label={t('today.lessons.ratingFor', { name })}
        choices={RATING_CHOICES}
        value={row.rating}
        onChange={(value) => set('rating', value)}
      />
      {[errors.student, errors.portion, errors.entry_date, errors.subject_id]
        .filter(Boolean)
        .map((problem) => (
          <AppText key={problem} variant="caption" color="danger" role="alert">
            {problem}
          </AppText>
        ))}
    </View>
  );
}

/** Lessons for several students at once (MU-021). Absent students are left out. */
export function TodayLessons({ date }: { date: string }) {
  const day = useClassAttendance(date);
  const subjects = useSubjects(false);
  const surahs = useSurahs();
  const books = useBooks();
  const save = useBulkProgress();
  const outbox = useOutbox();
  const [subjectId, setSubjectId] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>('sabaq');
  const [mode, setMode] = useState<PortionMode>('ayahs');
  const [bookId, setBookId] = useState<string | null>(null);
  const [rows, setRows] = useState<Record<string, LessonRow>>({});
  const [errors, setErrors] = useState<Record<string, ProgressFormErrors>>({});
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const queries = [day, subjects, surahs];
  if (queries.some((query) => query.isPending)) {
    return <LoadingState />;
  }
  if (day.isError || subjects.isError || surahs.isError) {
    return (
      <ErrorState
        message={(day.error ?? subjects.error ?? surahs.error)?.message}
        onRetry={() => queries.forEach((query) => void query.refetch())}
      />
    );
  }
  // Attendance waiting in the outbox counts too: absent students get no lesson row (MU-064).
  const waiting = new Map(pendingMarks(outbox.items, date).map((m) => [m.student_id, m.status]));
  const present = (day.data?.students ?? []).filter((row) => {
    const status = waiting.get(row.student_id) ?? row.status;
    return row.student_status === 'active' && status !== 'absent' && status !== 'excused';
  });
  const away = (day.data?.students.length ?? 0) - present.length;

  function chooseSubject(id: string) {
    setSubjectId(id);
    // A subject with a book starts in that book's pages (MU-070).
    const book = subjectBook(books.data, id);
    setMode(
      book ? 'pages' : defaultMode(subjects.data?.find((subject) => subject.id === id)?.kind),
    );
    setBookId(book?.id ?? null);
  }

  async function submit() {
    setMessage(null);
    if (!subjectId) {
      setMessage({ text: t('today.lessons.chooseSubject'), error: true });
      return;
    }
    const order = present.map((row) => ({
      studentId: row.student_id,
      row: rows[row.student_id] ?? emptyRow(),
    }));
    const checked = buildBulk(order, { date, subjectId, lessonType, mode, bookId }, surahs.data);
    if (!checked.ok) {
      setErrors(checked.errors);
      setMessage({ text: t('today.lessons.fix'), error: true });
      return;
    }
    if (!checked.entries.length) {
      setErrors({});
      setMessage({ text: t('today.lessons.noneEntered'), error: true });
      return;
    }
    setErrors({});
    // Each lesson gets its id here, so sending it again later can never record it twice.
    const entries = checked.entries.map((entry) => ({ ...entry, id: newId() }));
    try {
      await save.mutateAsync(entries);
      setRows({});
      setMessage({
        text: t('today.lessons.saved', { count: checked.entries.length }),
        error: false,
      });
    } catch (error) {
      if (isConnectionProblem(error)) {
        await outbox.enqueue({ kind: 'lessons', date, entries });
        setRows({});
        setMessage({ text: t('offline.lessonsKept', { count: entries.length }), error: false });
        return;
      }
      if (isApiError(error)) {
        setErrors(
          rowErrors(
            error.details,
            entries.map((entry) => entry.student_id),
          ),
        );
        setMessage({ text: error.message, error: true });
      } else {
        setMessage({ text: t('error.unexpected'), error: true });
      }
    }
  }

  if (!present.length) {
    return (
      <EmptyState title={t('today.noStudents.title')} message={t('today.lessons.nobodyHere')} />
    );
  }

  return (
    <View style={styles.list}>
      <Card>
        <ChoiceChips
          label={t('lesson.subject')}
          choices={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
          value={subjectId}
          onChange={chooseSubject}
        />
        <ChoiceChips
          label={t('lesson.type')}
          choices={TYPE_CHOICES}
          value={lessonType}
          onChange={setLessonType}
        />
        <ChoiceChips
          label={t('portion.measure')}
          choices={MODE_CHOICES}
          value={mode}
          onChange={setMode}
        />
        {mode === 'pages' && (books.data?.length || bookId) ? (
          <BookChoice books={books.data ?? []} value={bookId} onChange={setBookId} />
        ) : null}
        <AppText variant="caption" color="textMuted">
          {t('today.lessons.help')}
        </AppText>
        {away ? (
          <AppText variant="caption" color="textMuted">
            {t('today.lessons.away', { count: away })}
          </AppText>
        ) : null}
      </Card>
      {present.map((student) => (
        <Card key={student.student_id}>
          <View testID={`lesson-${student.student_id}`}>
            <StudentLessonRow
              name={student.full_name}
              studentId={student.student_id}
              subjectId={subjectId}
              row={rows[student.student_id] ?? emptyRow()}
              mode={mode}
              bookId={bookId}
              surahs={surahs.data ?? []}
              errors={errors[student.student_id] ?? {}}
              onChange={(row) => setRows((current) => ({ ...current, [student.student_id]: row }))}
            />
          </View>
        </Card>
      ))}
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
        title={t('today.lessons.save')}
        icon="save"
        fullWidth
        loading={save.isPending}
        onPress={() => void submit()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
});
