import { t } from '@/i18n';
import { formatMonth } from '@/utils/dates';

import type { Portion, ProgressEntry, Surah } from './types';

function surahName(surahs: Surah[] | undefined, id: number): string {
  return surahs?.find((surah) => surah.id === id)?.name_en ?? t('progress.surahNumber', { id });
}

/**
 * One line for a portion, in reading order:
 * `Al-Baqarah 1–5`, `An-Naba 1 – An-Nazi'at 10`, `Al-Fatiha`, `Pages 21–22`, `Lesson 7`.
 * A book's pages carry the book's title first: `Noorani Qaida · Pages 3–5` (MU-070).
 */
export function formatPortion(
  portion: Portion & { book?: { title: string } | null },
  surahs?: Surah[],
): string {
  const parts: string[] = [];
  const { surah_from: from, surah_to: to, ayah_from: a1, ayah_to: a2 } = portion;
  if (from !== null) {
    const end = to ?? from;
    const start = a1 !== null ? `${surahName(surahs, from)} ${a1}` : surahName(surahs, from);
    if (end === from) {
      parts.push(a1 !== null && a2 !== null && a2 !== a1 ? `${start}–${a2}` : start);
    } else {
      const finish = a2 !== null ? `${surahName(surahs, end)} ${a2}` : surahName(surahs, end);
      parts.push(`${start} – ${finish}`);
    }
  }
  if (portion.page_from !== null) {
    if (portion.book) {
      parts.push(portion.book.title);
    }
    parts.push(
      portion.page_to !== null && portion.page_to !== portion.page_from
        ? t('progress.pages', { from: portion.page_from, to: portion.page_to })
        : t('progress.page', { page: portion.page_from }),
    );
  }
  if (portion.book_lesson !== null) {
    parts.push(t('progress.bookLesson', { lesson: portion.book_lesson }));
  }
  if (portion.portion_text) {
    parts.push(portion.portion_text);
  }
  return parts.join(' · ');
}

/** `★★★★☆` for 4; empty when there is no rating. */
export function stars(rating: number | null): string {
  return rating ? '★'.repeat(rating) + '☆'.repeat(5 - rating) : '';
}

/** Entries grouped by calendar month, newest month first (input is newest first). */
export function groupByMonth(entries: ProgressEntry[]): { title: string; data: ProgressEntry[] }[] {
  const groups: { key: string; title: string; data: ProgressEntry[] }[] = [];
  for (const entry of entries) {
    const key = entry.entry_date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.data.push(entry);
    } else {
      groups.push({ key, title: formatMonth(entry.entry_date), data: [entry] });
    }
  }
  return groups.map(({ title, data }) => ({ title, data }));
}
