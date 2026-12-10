import { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  PixelRatio,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { AppText, Button, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { layout, spacing, useThemedStyles, type Palette } from '@/theme';

import { pageUri } from './api';
import type { BookPages, PageRange } from './types';

/** Space between pages, for their labels. */
const LABEL = 28;
const GAP = spacing.md;

type Props = {
  book: BookPages;
  /** The page to open at (1-based). */
  start: number;
  /** pick: tap the first and last page, then "Use these pages". */
  mode: 'read' | 'pick';
  /** Shown highlighted (a lesson opened from its card). */
  highlight?: PageRange | null;
  onPick?: (range: PageRange) => void;
  onCancel?: () => void;
};

/** Each page row's height and offset, so the list can jump straight to a page. */
export function layoutRows(sizes: [number, number][], width: number) {
  const rows: { length: number; offset: number }[] = [];
  for (const [w, h] of sizes) {
    const previous = rows[rows.length - 1];
    const offset = previous ? previous.offset + previous.length : 0;
    rows.push({ length: LABEL + Math.round((width * h) / w) + GAP, offset });
  }
  return rows;
}

export function pagesText(range: PageRange): string {
  return range.from === range.to
    ? t('books.pageOne', { page: range.from })
    : t('books.pageRange', { from: range.from, to: range.to });
}

/** A book's pages as images, scrolled top to bottom (MU-070). */
export function BookReader({ book, start, mode, highlight = null, onPick, onCancel }: Props) {
  const styles = useThemedStyles(makeStyles);
  const window = useWindowDimensions();
  const list = useRef<FlatList<number>>(null);
  const [taps, setTaps] = useState<{ first: number; second: number | null } | null>(null);
  const [goTo, setGoTo] = useState('');
  const [goError, setGoError] = useState<string | null>(null);

  const width = Math.min(window.width, layout.maxContentWidth) - 2 * layout.screenPadding;
  const pixels = width * PixelRatio.get();
  const pages = useMemo(
    () => Array.from({ length: book.page_count }, (_, index) => index + 1),
    [book.page_count],
  );
  const rows = useMemo(() => layoutRows(book.page_sizes, width), [book.page_sizes, width]);

  const picked: PageRange | null = taps
    ? {
        from: Math.min(taps.first, taps.second ?? taps.first),
        to: Math.max(taps.first, taps.second ?? taps.first),
      }
    : null;
  const shown = mode === 'pick' ? picked : highlight;
  const first = Math.min(Math.max(1, start), book.page_count);

  function tap(page: number) {
    setTaps((current) =>
      !current || current.second !== null
        ? { first: page, second: null }
        : { ...current, second: page },
    );
  }

  function jump() {
    const page = Number(goTo.trim());
    if (!/^\d+$/.test(goTo.trim()) || page < 1 || page > book.page_count) {
      setGoError(t('books.pageBetween', { count: book.page_count }));
      return;
    }
    setGoError(null);
    list.current?.scrollToIndex({ index: page - 1, animated: false });
  }

  const header = (
    <View style={styles.controls}>
      <AppText variant="title" role="heading">
        {book.title}
      </AppText>
      <View style={styles.row}>
        <View style={styles.grow}>
          <TextField
            label={t('books.goToPage')}
            value={goTo}
            onChangeText={setGoTo}
            error={goError ?? undefined}
            keyboardType="number-pad"
            maxLength={4}
            returnKeyType="go"
            onSubmitEditing={jump}
          />
        </View>
        <Button title={t('quran.go')} variant="secondary" onPress={jump} />
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        ref={list}
        testID="book-reader"
        data={pages}
        keyExtractor={(page) => String(page)}
        ListHeaderComponent={header}
        initialScrollIndex={first > 1 ? first - 1 : undefined}
        getItemLayout={(_, index) => ({ ...rows[index], index })}
        initialNumToRender={3}
        windowSize={5}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: page }) => {
          const [w, h] = book.page_sizes[page - 1];
          const selected = shown ? page >= shown.from && page <= shown.to : false;
          return (
            <View style={{ height: rows[page - 1].length }}>
              <AppText variant="caption" color="textMuted" style={styles.label}>
                {t('books.pageOne', { page })}
              </AppText>
              <Pressable
                testID={`book-page-${page}`}
                accessibilityRole={mode === 'pick' ? 'button' : 'image'}
                accessibilityLabel={t('books.pageOne', { page })}
                accessibilityState={{ selected }}
                onPress={mode === 'pick' ? () => tap(page) : undefined}
                style={[styles.page, selected && styles.selected]}
              >
                <Image
                  testID={`book-image-${page}`}
                  source={{ uri: pageUri(book, page, pixels) }}
                  style={{ width, height: Math.round((width * h) / w) }}
                  resizeMode="contain"
                />
              </Pressable>
            </View>
          );
        }}
      />
      {mode === 'pick' ? (
        <View style={styles.bar} testID="book-pick-bar">
          <AppText accessibilityLiveRegion="polite" testID="book-selection">
            {picked ? pagesText(picked) : t('books.tapFirst')}
          </AppText>
          {picked && taps?.second === null ? (
            <AppText variant="caption" color="textMuted">
              {t('books.tapLast')}
            </AppText>
          ) : null}
          <View style={styles.row}>
            <Button
              title={t('books.use')}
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
      maxWidth: layout.maxContentWidth,
      width: '100%',
      alignSelf: 'center',
    },
    controls: { gap: spacing.sm, marginBottom: spacing.md },
    row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, flexWrap: 'wrap' },
    grow: { flex: 1, minWidth: 96 },
    label: { height: LABEL, textAlign: 'center', textAlignVertical: 'center' },
    page: {
      borderWidth: 3,
      borderColor: colors.border,
      backgroundColor: '#ffffff',
      margin: -3,
    },
    selected: { borderColor: colors.primary },
    bar: {
      gap: spacing.sm,
      padding: layout.screenPadding,
      borderTopWidth: layout.borderWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
  });
