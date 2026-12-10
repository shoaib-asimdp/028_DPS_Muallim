import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText, ArabicText, Button, Screen, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { layout, radius, spacing, useThemedStyles, type Palette } from '@/theme';

import type { Surah } from './types';

type Props = {
  label: string;
  surahs: Surah[];
  value: number | null;
  onChange: (id: number | null) => void;
  error?: string;
  /** Show a "None" choice (for the optional end surah). */
  optional?: boolean;
  /** Spoken name when the visible label is not enough (e.g. one picker per student). */
  accessibilityName?: string;
};

function matches(surah: Surah, query: string): boolean {
  const q = query.trim().toLowerCase();
  return (
    !q ||
    String(surah.id) === q ||
    surah.name_en
      .toLowerCase()
      .replace(/[^a-z]/g, '')
      .includes(q.replace(/[^a-z]/g, '')) ||
    surah.name_ar.includes(query.trim())
  );
}

/** Choose a surah by number, English or Arabic name. */
export function SurahPicker({
  label,
  surahs,
  value,
  onChange,
  error,
  optional = false,
  accessibilityName = label,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = surahs.find((surah) => surah.id === value);
  const shown = surahs.filter((surah) => matches(surah, query));

  function choose(id: number | null) {
    onChange(id);
    setOpen(false);
    setQuery('');
  }

  return (
    <View style={styles.field}>
      <AppText variant="label">{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityName}: ${selected ? `${selected.id} ${selected.name_en}` : t('surah.none')}`}
        onPress={() => setOpen(true)}
        style={[styles.box, error ? styles.boxError : null]}
      >
        {selected ? (
          <View style={styles.choice}>
            <AppText>{`${selected.id}. ${selected.name_en}`}</AppText>
            <ArabicText>{selected.name_ar}</ArabicText>
          </View>
        ) : (
          <AppText color="textMuted">{t('surah.choose')}</AppText>
        )}
      </Pressable>
      {error ? (
        <AppText variant="caption" color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <Screen scroll={false} edges={['top', 'bottom', 'left', 'right']} testID="surah-picker">
          <TextField
            label={t('surah.search')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
          <FlatList
            data={shown}
            keyExtractor={(surah) => String(surah.id)}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              optional ? (
                <Button
                  title={t('surah.sameAsStart')}
                  variant="ghost"
                  onPress={() => choose(null)}
                />
              ) : undefined
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.id} ${item.name_en}`}
                onPress={() => choose(item.id)}
                style={styles.row}
              >
                <AppText style={styles.number}>{item.id}</AppText>
                <AppText style={styles.grow}>{item.name_en}</AppText>
                <ArabicText>{item.name_ar}</ArabicText>
              </Pressable>
            )}
          />
          <Button
            title={t('common.cancel')}
            variant="ghost"
            fullWidth
            onPress={() => setOpen(false)}
          />
        </Screen>
      </Modal>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    field: { gap: spacing.xs },
    box: {
      minHeight: layout.minTouchTarget,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.input,
      backgroundColor: colors.surface,
    },
    boxError: { borderColor: colors.danger },
    choice: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: layout.minTouchTarget,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    number: { width: 32 },
    grow: { flex: 1 },
  });
