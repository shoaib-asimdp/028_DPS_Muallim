import type { Ayah, QuranRange } from './quran';

type AyahFields = {
  surahFrom: number | null;
  ayahFrom: string;
  surahTo: number | null;
  ayahTo: string;
};

/** A picked portion as the forms' ayah fields; "to surah" only when it is another surah. */
export function ayahFields(range: QuranRange, single = false): AyahFields {
  return {
    surahFrom: range.from.surah,
    ayahFrom: String(range.from.ayah),
    surahTo: range.to.surah !== range.from.surah ? range.to.surah : null,
    ayahTo: single ? '' : String(range.to.ayah),
  };
}

/** A picked portion as the forms' page fields. */
export function pageFields(range: QuranRange): { pageFrom: string; pageTo: string } {
  return { pageFrom: String(range.pageFrom), pageTo: String(range.pageTo) };
}

/** The first ayah typed in a form, if it is a whole number. */
export function typedAyah(values: { surahFrom: number | null; ayahFrom: string }): Ayah | null {
  const ayah = Number(values.ayahFrom);
  return values.surahFrom && Number.isInteger(ayah) && ayah >= 1
    ? { surah: values.surahFrom, ayah }
    : null;
}
