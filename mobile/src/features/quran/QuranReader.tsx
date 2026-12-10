import { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, TextField } from '@/components/ui';
import { SurahPicker } from '@/features/progress/SurahPicker';
import type { Surah } from '@/features/progress/types';
import { t } from '@/i18n';
import { layout, radius, spacing, useThemedStyles, type Palette } from '@/theme';

import {
  ayahCount,
  ayahMark,
  ayahText,
  inRange,
  juzOf,
  juzStart,
  JUZ_COUNT,
  pageOf,
  pageStart,
  PAGE_COUNT,
  rangeOf,
  startsJuz,
  startsPage,
  SURAH_COUNT,
  TANZIL_URL,
  type Ayah,
  type QuranRange,
} from './quran';

export const QURAN_FONT = 'AmiriQuran_400Regular';
/** Ayahs shown before the one the reader opens at, for context. */
const CONTEXT = 2;
/** How many earlier ayahs "Earlier ayahs" adds. */
const EARLIER = 20;

type Props = {
  /** Where to open. */
  start: Ayah;
  /** Names for the surah list and headings (from the server, when loaded). */
  surahs: Surah[];
  /** pick: tap the first and last ayah, then "Use this portion". */
  mode: 'read' | 'pick';
  /** Pick a single ayah (a mistake's place). */
  single?: boolean;
  /** Shown highlighted (a lesson opened from its card). */
  highlight?: QuranRange | null;
  onPick?: (range: QuranRange) => void;
  onCancel?: () => void;
};

function surahName(surahs: Surah[], surah: number): string {
  const found = surahs.find((item) => item.id === surah);
  return found ? found.name_en : t('quran.surahNumber', { number: surah });
}

/** "Al-Baqarah 6 – 16" or "Al-Baqarah 286 – Al-Imran 5", with the pages. */
export function rangeText(surahs: Surah[], range: QuranRange): string {
  const { from, to } = range;
  const ayahs =
    from.surah === to.surah
      ? from.ayah === to.ayah
        ? `${surahName(surahs, from.surah)} ${from.ayah}`
        : `${surahName(surahs, from.surah)} ${from.ayah} – ${to.ayah}`
      : `${surahName(surahs, from.surah)} ${from.ayah} – ${surahName(surahs, to.surah)} ${to.ayah}`;
  const pages =
    range.pageFrom === range.pageTo
      ? t('quran.page', { page: range.pageFrom })
      : t('quran.pages', { from: range.pageFrom, to: range.pageTo });
  return `${ayahs} · ${pages}`;
}

/**
 * The Quran (Tanzil's Uthmani text), one surah at a time from a starting ayah (MU-068).
 * In pick mode the Muallim taps the first and the last ayah of the portion.
 */
export function QuranReader({
  start,
  surahs,
  mode,
  single = false,
  highlight = null,
  onPick,
  onCancel,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  const [view, setView] = useState({
    surah: start.surah,
    first: Math.max(1, start.ayah - CONTEXT),
  });
  const [taps, setTaps] = useState<{ first: Ayah; second: Ayah | null } | null>(null);
  const [page, setPage] = useState('');
  const [juz, setJuz] = useState('');

  const picked = taps ? rangeOf(taps.first, taps.second ?? taps.first) : null;
  const shown = mode === 'pick' ? picked : highlight;
  const ayahs = useMemo(() => {
    const count = ayahCount(view.surah);
    return Array.from({ length: count - view.first + 1 }, (_, index) => view.first + index);
  }, [view]);

  const open = (place: Ayah) =>
    setView({ surah: place.surah, first: Math.max(1, place.ayah - CONTEXT) });
  const goTo = (value: string, max: number, startOf: (n: number) => Ayah) => {
    const number = Number(value);
    if (Number.isInteger(number) && number >= 1 && number <= max) {
      open(startOf(number));
    }
  };
  // A first tap starts a portion (a whole one when picking a single ayah); the next ends it.
  const tap = (place: Ayah) =>
    setTaps((previous) =>
      !previous || previous.second
        ? { first: place, second: single ? place : null }
        : { first: previous.first, second: place },
    );

  const name = surahName(surahs, view.surah);
  const header = (
    <View style={styles.controls}>
      <SurahPicker
        label={t('quran.surah')}
        surahs={surahs}
        value={view.surah}
        onChange={(surah) => surah && open({ surah, ayah: 1 })}
      />
      <View style={styles.row}>
        <View style={styles.grow}>
          <TextField
            label={t('quran.goToPage', { count: PAGE_COUNT })}
            value={page}
            onChangeText={setPage}
            keyboardType="number-pad"
            maxLength={3}
            onSubmitEditing={() => goTo(page, PAGE_COUNT, pageStart)}
          />
        </View>
        <Button
          title={t('quran.go')}
          variant="secondary"
          accessibilityLabel={t('quran.goToPageButton')}
          onPress={() => goTo(page, PAGE_COUNT, pageStart)}
        />
        <View style={styles.grow}>
          <TextField
            label={t('quran.goToJuz', { count: JUZ_COUNT })}
            value={juz}
            onChangeText={setJuz}
            keyboardType="number-pad"
            maxLength={2}
            onSubmitEditing={() => goTo(juz, JUZ_COUNT, juzStart)}
          />
        </View>
        <Button
          title={t('quran.go')}
          variant="secondary"
          accessibilityLabel={t('quran.goToJuzButton')}
          onPress={() => goTo(juz, JUZ_COUNT, juzStart)}
        />
      </View>
      <AppText variant="title" role="heading">
        {name}
      </AppText>
      {view.first > 1 ? (
        <Button
          title={t('quran.earlier')}
          variant="ghost"
          onPress={() => setView({ surah: view.surah, first: Math.max(1, view.first - EARLIER) })}
        />
      ) : null}
    </View>
  );

  const footer = (
    <View style={styles.after}>
      <View style={styles.row}>
        {view.surah > 1 ? (
          <Button
            title={t('quran.previousSurah')}
            variant="secondary"
            onPress={() => open({ surah: view.surah - 1, ayah: 1 })}
          />
        ) : null}
        {view.surah < SURAH_COUNT ? (
          <Button
            title={t('quran.nextSurah')}
            variant="secondary"
            onPress={() => open({ surah: view.surah + 1, ayah: 1 })}
          />
        ) : null}
      </View>
      <AppText variant="caption" color="textMuted">
        {t('quran.source')}
      </AppText>
      <Button
        title={TANZIL_URL.replace('https://', '')}
        variant="ghost"
        accessibilityRole="link"
        onPress={() => void Linking.openURL(TANZIL_URL)}
      />
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        testID="quran-reader"
        data={ayahs}
        keyExtractor={(ayah) => `${view.surah}:${ayah}`}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        initialNumToRender={12}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: ayah }) => {
          const place = { surah: view.surah, ayah };
          const selected = shown ? inRange(place, shown) : false;
          const marker =
            startsPage(place) || ayah === view.first
              ? [
                  t('quran.page', { page: pageOf(place) }),
                  startsJuz(place) || ayah === view.first
                    ? t('quran.juz', { juz: juzOf(place) })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : null;
          return (
            <View>
              {marker ? (
                <AppText variant="caption" color="textMuted" style={styles.marker}>
                  {marker}
                </AppText>
              ) : null}
              <Pressable
                testID={`ayah-${view.surah}-${ayah}`}
                accessibilityRole={mode === 'pick' ? 'button' : 'text'}
                accessibilityLabel={t('quran.ayahLabel', { surah: name, ayah })}
                accessibilityState={{ selected }}
                onPress={mode === 'pick' ? () => tap(place) : undefined}
                style={[styles.ayah, selected && styles.selected]}
              >
                <AppText style={styles.arabic}>
                  {ayahText(view.surah, ayah)} {ayahMark(ayah)}
                </AppText>
              </Pressable>
            </View>
          );
        }}
      />
      {mode === 'pick' ? (
        <View style={styles.bar} testID="quran-pick-bar">
          <AppText accessibilityLiveRegion="polite" testID="quran-selection">
            {picked ? rangeText(surahs, picked) : single ? t('quran.tapAyah') : t('quran.tapFirst')}
          </AppText>
          {picked && !single && !taps?.second ? (
            <AppText variant="caption" color="textMuted">
              {t('quran.tapLast')}
            </AppText>
          ) : null}
          <View style={styles.row}>
            <Button
              title={t('quran.use')}
              icon="done"
              disabled={!picked}
              onPress={() => picked && onPick?.(picked)}
            />
            <Button title={t('common.cancel')} variant="secondary" onPress={onCancel} />
            {picked ? (
              <Button title={t('quran.clear')} variant="ghost" onPress={() => setTaps(null)} />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    list: {
      padding: layout.screenPadding,
      gap: spacing.xs,
      maxWidth: layout.maxContentWidth,
      width: '100%',
      alignSelf: 'center',
    },
    controls: { gap: spacing.sm, marginBottom: spacing.md },
    row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, flexWrap: 'wrap' },
    grow: { flex: 1, minWidth: 96 },
    marker: { marginTop: spacing.md, textAlign: 'center' },
    ayah: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.input,
    },
    selected: { backgroundColor: colors.primaryMuted },
    arabic: {
      fontFamily: QURAN_FONT,
      fontSize: 24,
      lineHeight: 52,
      fontWeight: 'normal',
      writingDirection: 'rtl',
      textAlign: 'right',
      color: colors.text,
    },
    after: { gap: spacing.sm, marginTop: spacing.lg },
    bar: {
      gap: spacing.sm,
      padding: layout.screenPadding,
      borderTopWidth: layout.borderWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
  });
