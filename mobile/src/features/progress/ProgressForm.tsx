import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  ErrorState,
  LoadingState,
  TextField,
  type Choice,
} from '@/components/ui';
import { useBooks } from '@/features/books/api';
import { BookChoice, subjectBook } from '@/features/books/BookChoice';
import { BookPickerButton } from '@/features/books/BookPickerButton';
import type { BookRef } from '@/features/books/types';
import { ayahFields, pageFields, typedAyah } from '@/features/quran/fields';
import { QuranPickerButton } from '@/features/quran/QuranPickerButton';
import { useSubjects } from '@/features/subjects/api';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { useSurahs } from './api';
import {
  defaultMode,
  PORTION_MODES,
  validateProgressForm,
  type PortionMode,
  type ProgressFormErrors,
  type ProgressFormValues,
} from './form';
import { SurahPicker } from './SurahPicker';
import { LESSON_TYPES, OUTCOMES, type ProgressInput } from './types';

const TYPE_CHOICES = LESSON_TYPES.map((value) => ({ value, label: t(`lesson.type.${value}`) }));
const OUTCOME_CHOICES = OUTCOMES.map((value) => ({ value, label: t(`lesson.outcome.${value}`) }));
const MODE_CHOICES = PORTION_MODES.map((value) => ({ value, label: t(`portion.mode.${value}`) }));
const RATING_CHOICES: Choice<ProgressFormValues['rating']>[] = [
  { value: '', label: t('lesson.noRating') },
  ...(['1', '2', '3', '4', '5'] as const).map((value) => ({ value, label: value })),
];

type Props = {
  initial: ProgressFormValues;
  /** The lesson's book when editing, shown even if it has since been archived (MU-070). */
  initialBook?: BookRef | null;
  /** The student, so the Quran reader can open where they last stopped (MU-068). */
  studentId?: string;
  submitLabel: string;
  /** Throw ApiError to show the server's messages on the fields. */
  onSubmit: (input: ProgressInput) => Promise<void>;
  onCancel: () => void;
};

/** Record or correct a lesson (MU-020, MU-022). */
export function ProgressForm({
  initial,
  initialBook,
  studentId,
  submitLabel,
  onSubmit,
  onCancel,
}: Props) {
  const subjects = useSubjects(false);
  const books = useBooks();
  const surahs = useSurahs();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<ProgressFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof ProgressFormValues>(field: K, value: ProgressFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function chooseSubject(id: string) {
    const kind = subjects.data?.find((subject) => subject.id === id)?.kind;
    const book = subjectBook(books.data, id);
    setValues((current) =>
      current.subjectId
        ? { ...current, subjectId: id }
        : {
            ...current,
            subjectId: id,
            // The usual measure for the subject: its book's pages when it has a book (MU-070).
            mode: book ? 'pages' : defaultMode(kind),
            bookId: book?.id ?? null,
          },
    );
  }

  async function submit() {
    if (saving) {
      return;
    }
    setFormError(null);
    const checked = validateProgressForm(values, surahs.data);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(checked.input);
    } catch (error) {
      if (isApiError(error)) {
        setErrors(error.fieldErrors() as ProgressFormErrors);
        setFormError(error.message);
      } else {
        setFormError(t('error.unexpected'));
      }
      setSaving(false);
    }
  }

  if (subjects.isPending || surahs.isPending) {
    return <LoadingState />;
  }
  if (subjects.isError || surahs.isError) {
    return (
      <ErrorState
        message={(subjects.error ?? surahs.error)?.message}
        onRetry={() => {
          void subjects.refetch();
          void surahs.refetch();
        }}
      />
    );
  }

  const subjectChoices = subjects.data.map((subject) => ({
    value: subject.id,
    label: subject.name,
  }));
  const portionProblem = errors.portion;
  return (
    <Card>
      <ChoiceChips
        label={t('lesson.subject')}
        choices={subjectChoices}
        value={values.subjectId}
        onChange={chooseSubject}
        disabled={saving}
      />
      {errors.subject_id ? (
        <AppText variant="caption" color="danger" role="alert">
          {errors.subject_id}
        </AppText>
      ) : null}
      <TextField
        label={t('lesson.date')}
        helperText={t('student.dateHelp')}
        value={values.entryDate}
        onChangeText={(value) => set('entryDate', value)}
        error={errors.entry_date}
        editable={!saving}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      <ChoiceChips
        label={t('lesson.type')}
        choices={TYPE_CHOICES}
        value={values.lessonType}
        onChange={(value) => set('lessonType', value)}
        disabled={saving}
      />

      <AppText variant="subtitle">{t('portion.title')}</AppText>
      <ChoiceChips
        label={t('portion.measure')}
        choices={MODE_CHOICES}
        value={values.mode}
        onChange={(value: PortionMode) => set('mode', value)}
        disabled={saving}
      />
      {values.mode === 'pages' && (books.data?.length || values.bookId) ? (
        <BookChoice
          books={books.data ?? []}
          kept={initialBook}
          value={values.bookId}
          disabled={saving}
          onChange={(bookId) => set('bookId', bookId)}
        />
      ) : null}
      {values.mode === 'pages' && values.bookId ? (
        <BookPickerButton
          bookId={values.bookId}
          current={Number(values.pageFrom) || null}
          lastOf={studentId ? { studentId, subjectId: values.subjectId } : undefined}
          disabled={saving}
          onPick={(range) =>
            setValues((current) => ({
              ...current,
              pageFrom: String(range.from),
              pageTo: String(range.to),
            }))
          }
        />
      ) : values.mode === 'ayahs' || values.mode === 'pages' ? (
        <QuranPickerButton
          current={typedAyah(values)}
          lastOf={studentId ? { studentId, subjectId: values.subjectId } : undefined}
          disabled={saving}
          onPick={(range) =>
            setValues((current) => ({
              ...current,
              ...(current.mode === 'pages' ? pageFields(range) : ayahFields(range)),
            }))
          }
        />
      ) : null}
      {values.mode === 'ayahs' ? (
        <View style={styles.group}>
          <SurahPicker
            label={t('portion.surahFrom')}
            surahs={surahs.data}
            value={values.surahFrom}
            onChange={(id) => set('surahFrom', id)}
            error={errors.surah_from}
          />
          <View style={styles.pair}>
            <View style={styles.half}>
              <TextField
                label={t('portion.ayahFrom')}
                value={values.ayahFrom}
                onChangeText={(value) => set('ayahFrom', value)}
                error={errors.ayah_from}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
            <View style={styles.half}>
              <TextField
                label={t('portion.ayahTo')}
                value={values.ayahTo}
                onChangeText={(value) => set('ayahTo', value)}
                error={errors.ayah_to}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
          </View>
          <SurahPicker
            label={t('portion.surahTo')}
            surahs={surahs.data}
            value={values.surahTo}
            onChange={(id) => set('surahTo', id)}
            error={errors.surah_to}
            optional
          />
        </View>
      ) : null}
      {values.mode === 'pages' ? (
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField
              label={t('portion.pageFrom')}
              value={values.pageFrom}
              onChangeText={(value) => set('pageFrom', value)}
              error={errors.page_from ?? errors.book_id}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>
          <View style={styles.half}>
            <TextField
              label={t('portion.pageTo')}
              value={values.pageTo}
              onChangeText={(value) => set('pageTo', value)}
              error={errors.page_to}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>
        </View>
      ) : null}
      {values.mode === 'lesson' ? (
        <TextField
          label={t('portion.bookLesson')}
          value={values.bookLesson}
          onChangeText={(value) => set('bookLesson', value)}
          error={errors.book_lesson}
          keyboardType="number-pad"
          maxLength={3}
        />
      ) : null}
      <TextField
        label={
          values.mode === 'text'
            ? t('portion.text')
            : `${t('portion.note')} (${t('common.optional')})`
        }
        value={values.portionText}
        onChangeText={(value) => set('portionText', value)}
        error={errors.portion_text}
        editable={!saving}
        maxLength={300}
      />
      {portionProblem ? (
        <AppText variant="caption" color="danger" role="alert">
          {portionProblem}
        </AppText>
      ) : null}

      <ChoiceChips
        label={t('lesson.outcome')}
        choices={OUTCOME_CHOICES}
        value={values.outcome}
        onChange={(value) => set('outcome', value)}
        disabled={saving}
      />
      <ChoiceChips
        label={t('lesson.rating')}
        choices={RATING_CHOICES}
        value={values.rating}
        onChange={(value) => set('rating', value)}
        disabled={saving}
      />
      <TextField
        label={`${t('lesson.remarks')} (${t('common.optional')})`}
        helperText={t('lesson.remarksHelp')}
        value={values.remarks}
        onChangeText={(value) => set('remarks', value)}
        error={errors.remarks}
        editable={!saving}
        multiline
        maxLength={2000}
      />
      {formError ? (
        <AppText color="danger" role="alert" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}
      <Button
        title={submitLabel}
        icon="save"
        loading={saving}
        fullWidth
        onPress={() => void submit()}
      />
      <Button
        title={t('common.cancel')}
        variant="ghost"
        disabled={saving}
        fullWidth
        onPress={onCancel}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.md },
  pair: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
});
