import { JUZ_STARTS, PAGE_STARTS } from './data/mushaf';

/** A place in the Quran. */
export type Ayah = { surah: number; ayah: number };
/** A marked portion, first to last ayah, with its Madani mushaf pages. */
export type QuranRange = { from: Ayah; to: Ayah; pageFrom: number; pageTo: number };

type QuranData = { notice: string; surahs: string[][] };
let data: QuranData | null = null;

/** The Tanzil text (MU-068), loaded the first time it is needed (about 1.4 MB). */
function quran(): QuranData {
  if (!data) {
    data = require('./data/uthmani.json') as QuranData;
  }
  return data;
}

export const SURAH_COUNT = 114;
export const PAGE_COUNT = PAGE_STARTS.length - 1;
export const JUZ_COUNT = JUZ_STARTS.length - 1;
export const TANZIL_URL = 'https://tanzil.net';

export function ayahCount(surah: number): number {
  return quran().surahs[surah - 1]?.length ?? 0;
}

/** One ayah's text, exactly as in Tanzil's file. */
export function ayahText(surah: number, ayah: number): string {
  return quran().surahs[surah - 1]?.[ayah - 1] ?? '';
}

/** Tanzil's copyright notice, shown with the text as its terms ask. */
export function tanzilNotice(): string {
  return quran().notice;
}

export function isAyah(place: Ayah): boolean {
  return (
    Number.isInteger(place.surah) &&
    place.surah >= 1 &&
    place.surah <= SURAH_COUNT &&
    Number.isInteger(place.ayah) &&
    place.ayah >= 1 &&
    place.ayah <= ayahCount(place.surah)
  );
}

/** Negative when `a` comes first. */
export function compare(a: Ayah, b: Ayah): number {
  return a.surah - b.surah || a.ayah - b.ayah;
}

function lastStartAtOrBefore(starts: readonly (readonly [number, number])[], place: Ayah) {
  let low = 0;
  let high = starts.length - 2; // the last entry is the end marker
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const [surah, ayah] = starts[middle];
    if (compare({ surah, ayah }, place) <= 0) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low + 1;
}

/** The Madani mushaf page (1–604) an ayah is on. */
export function pageOf(place: Ayah): number {
  return lastStartAtOrBefore(PAGE_STARTS, place);
}

/** The juz (1–30) an ayah is in. */
export function juzOf(place: Ayah): number {
  return lastStartAtOrBefore(JUZ_STARTS, place);
}

export function pageStart(page: number): Ayah {
  const [surah, ayah] = PAGE_STARTS[page - 1];
  return { surah, ayah };
}

export function juzStart(juz: number): Ayah {
  const [surah, ayah] = JUZ_STARTS[juz - 1];
  return { surah, ayah };
}

/** Whether `place` begins a page or a juz (the reader marks these). */
export function startsPage(place: Ayah): boolean {
  return compare(pageStart(pageOf(place)), place) === 0;
}

export function startsJuz(place: Ayah): boolean {
  return compare(juzStart(juzOf(place)), place) === 0;
}

/** The two taps in reading order, with their pages. */
export function rangeOf(first: Ayah, second: Ayah = first): QuranRange {
  const [from, to] = compare(first, second) <= 0 ? [first, second] : [second, first];
  return { from, to, pageFrom: pageOf(from), pageTo: pageOf(to) };
}

export function inRange(place: Ayah, range: Pick<QuranRange, 'from' | 'to'>): boolean {
  return compare(range.from, place) <= 0 && compare(place, range.to) <= 0;
}

/** The ayah after `place`: the next surah's first after a surah's last; null after the end. */
export function nextAyah(place: Ayah): Ayah | null {
  if (place.ayah < ayahCount(place.surah)) {
    return { surah: place.surah, ayah: place.ayah + 1 };
  }
  return place.surah < SURAH_COUNT ? { surah: place.surah + 1, ayah: 1 } : null;
}

/** The surah and ayah numbers to an Arabic ayah-end mark, e.g. 12 → ﴿١٢﴾. */
export function ayahMark(ayah: number): string {
  const digits = String(ayah).replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));
  return `﴿${digits}﴾`;
}
