import { StyleSheet, View } from 'react-native';

import { ChoiceChips, TextField, type Choice } from '@/components/ui';
import { ayahFields, pageFields, typedAyah } from '@/features/quran/fields';
import { QuranPickerButton } from '@/features/quran/QuranPickerButton';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import type { PortionErrors, PortionMode, PortionValues } from './form';
import { SurahPicker } from './SurahPicker';
import type { Surah } from './types';

type Values<M extends string> = Omit<PortionValues, 'mode'> & { mode: M };

type Props<M extends string> = {
  values: Values<M>;
  /** Called with the changed fields. */
  onChange: (patch: Partial<Values<M>>) => void;
  modes: Choice<M>[];
  errors: PortionErrors;
  surahs: Surah[];
  disabled?: boolean;
  /** Offer "Choose in the Quran" (MU-068); `single` picks one ayah (a mistake's place). */
  quran?: { single?: boolean };
};

/** How the portion is measured, then its fields: ayahs, pages, a lesson number or text. */
export function PortionFields<M extends string>({
  values,
  onChange,
  modes,
  errors,
  surahs,
  disabled,
  quran,
}: Props<M>) {
  const mode = values.mode as M | PortionMode;
  const set = <K extends keyof Values<M>>(field: K, value: Values<M>[K]) =>
    onChange({ [field]: value } as Partial<Values<M>>);
  const number = (
    label: string,
    field: 'ayahFrom' | 'ayahTo' | 'pageFrom' | 'pageTo' | 'bookLesson',
    error?: string,
  ) => (
    <View style={styles.half}>
      <TextField
        label={label}
        value={values[field]}
        onChangeText={(value) => set(field, value)}
        error={error}
        editable={!disabled}
        keyboardType="number-pad"
        maxLength={3}
      />
    </View>
  );
  return (
    <View style={styles.group}>
      <ChoiceChips<M>
        label={t('portion.measure')}
        choices={modes}
        value={values.mode}
        onChange={(value) => set('mode', value)}
        disabled={disabled}
      />
      {quran && (mode === 'ayahs' || mode === 'pages') ? (
        <QuranPickerButton
          current={typedAyah(values)}
          single={quran.single && mode === 'ayahs'}
          disabled={disabled}
          onPick={(range) =>
            onChange(
              (mode === 'pages' ? pageFields(range) : ayahFields(range, quran.single)) as Partial<
                Values<M>
              >,
            )
          }
        />
      ) : null}
      {mode === 'ayahs' ? (
        <View style={styles.group}>
          <SurahPicker
            label={t('portion.surahFrom')}
            surahs={surahs}
            value={values.surahFrom}
            onChange={(id) => set('surahFrom', id)}
            error={errors.surah_from}
          />
          <View style={styles.pair}>
            {number(t('portion.ayahFrom'), 'ayahFrom', errors.ayah_from)}
            {number(t('portion.ayahTo'), 'ayahTo', errors.ayah_to)}
          </View>
        </View>
      ) : null}
      {mode === 'pages' ? (
        <View style={styles.pair}>
          {number(t('portion.pageFrom'), 'pageFrom', errors.page_from)}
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
          value={values.portionText}
          onChangeText={(value) => set('portionText', value)}
          error={errors.portion_text}
          editable={!disabled}
          maxLength={300}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
});
