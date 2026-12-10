import type { ProgressEntry } from '@/features/progress/types';

import { isAyah, nextAyah, type Ayah } from './quran';

/** Where a lesson ends, when it was recorded in ayahs. */
export function endOf(
  entry: Pick<ProgressEntry, 'surah_from' | 'ayah_from' | 'surah_to' | 'ayah_to'>,
): Ayah | null {
  const surah = entry.surah_to ?? entry.surah_from;
  const ayah = entry.ayah_to ?? entry.ayah_from;
  if (!surah || !ayah) {
    return null;
  }
  const place = { surah, ayah };
  return isAyah(place) ? place : null;
}

/**
 * Where the reader opens (MU-068): the portion already in the form; otherwise just after
 * where the student last stopped; otherwise Al-Fatiha.
 */
export function startPlace(current: Ayah | null, latest: Parameters<typeof endOf>[0] | null) {
  if (current && isAyah(current)) {
    return current;
  }
  const end = latest ? endOf(latest) : null;
  return (end && nextAyah(end)) ?? end ?? { surah: 1, ayah: 1 };
}
