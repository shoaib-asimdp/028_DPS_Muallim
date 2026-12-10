/** MU-068: the Quran text, the mushaf index and the reader. */
import { render, screen, userEvent } from '@testing-library/react-native';

import { ayahFields, pageFields, typedAyah } from '@/features/quran/fields';
import {
  ayahCount,
  ayahMark,
  ayahText,
  compare,
  inRange,
  juzOf,
  juzStart,
  nextAyah,
  pageOf,
  pageStart,
  PAGE_COUNT,
  rangeOf,
  tanzilNotice,
} from '@/features/quran/quran';
import { QuranReader, rangeText } from '@/features/quran/QuranReader';
import { endOf, startPlace } from '@/features/quran/start';

type Hash = { update: (text: string, encoding: 'utf8') => { digest: (as: 'hex') => string } };
const { createHash } = jest.requireActual<{ createHash: (algorithm: string) => Hash }>('crypto');

/** SHA-256 of Tanzil's ayah lines ("surah|ayah|text"), printed by scripts/build_quran_data.py. */
const TANZIL_SHA256 = 'c3866e77825471311a353a733e4deb05db3d3bee20f5bcd5c1a15a78189971e8';

const surahs = [
  { id: 1, name_en: 'Al-Fatiha', name_ar: 'الفاتحة', ayah_count: 7 },
  { id: 2, name_en: 'Al-Baqarah', name_ar: 'البقرة', ayah_count: 286 },
  { id: 78, name_en: 'An-Naba', name_ar: 'النبأ', ayah_count: 40 },
  { id: 112, name_en: 'Al-Ikhlas', name_ar: 'الإخلاص', ayah_count: 4 },
];
const at = (surah: number, ayah: number) => ({ surah, ayah });

describe('the Quran text (MU-068)', () => {
  it("is Tanzil's complete text, unchanged, with its notice", () => {
    const lines: string[] = [];
    for (let surah = 1; surah <= 114; surah += 1) {
      for (let ayah = 1; ayah <= ayahCount(surah); ayah += 1) {
        lines.push(`${surah}|${ayah}|${ayahText(surah, ayah)}`);
      }
    }
    expect(lines).toHaveLength(6236);
    expect(createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex')).toBe(TANZIL_SHA256);
    expect(tanzilNotice()).toContain('Tanzil Quran Text (Uthmani');
    expect(tanzilNotice()).toContain('Creative Commons Attribution 3.0');
    expect(ayahCount(2)).toBe(286);
    expect(ayahText(115, 1)).toBe('');
  });

  it('knows the Madani page and juz of every ayah', () => {
    expect(PAGE_COUNT).toBe(604);
    expect(pageOf(at(1, 1))).toBe(1);
    expect(pageOf(at(2, 5))).toBe(2);
    expect(pageOf(at(2, 6))).toBe(3);
    expect(pageOf(at(114, 6))).toBe(604);
    expect(pageStart(604)).toEqual(at(112, 1));
    expect(juzOf(at(2, 141))).toBe(1);
    expect(juzOf(at(2, 142))).toBe(2);
    expect(juzOf(at(78, 1))).toBe(30);
    expect(juzStart(30)).toEqual(at(78, 1));
  });

  it('orders taps, finds the next ayah and writes ayah marks', () => {
    expect(rangeOf(at(2, 10), at(2, 6))).toEqual({
      from: at(2, 6),
      to: at(2, 10),
      pageFrom: 3,
      pageTo: 3,
    });
    expect(rangeOf(at(2, 20))).toMatchObject({ from: at(2, 20), to: at(2, 20), pageTo: 4 });
    expect(inRange(at(2, 8), rangeOf(at(2, 6), at(2, 10)))).toBe(true);
    expect(inRange(at(3, 1), rangeOf(at(2, 6), at(2, 10)))).toBe(false);
    expect(compare(at(1, 7), at(2, 1))).toBeLessThan(0);
    expect(nextAyah(at(1, 7))).toEqual(at(2, 1));
    expect(nextAyah(at(114, 6))).toBeNull();
    expect(ayahMark(12)).toBe('﴿١٢﴾');
  });

  it('opens at the form, else after the last lesson, else Al-Fatiha', () => {
    const lesson = { surah_from: 2, ayah_from: 1, surah_to: 2, ayah_to: 5 };
    expect(startPlace(at(78, 3), lesson)).toEqual(at(78, 3));
    expect(startPlace(null, lesson)).toEqual(at(2, 6));
    expect(startPlace(null, { ...lesson, ayah_to: 286 })).toEqual(at(3, 1));
    expect(startPlace(null, { ...lesson, surah_to: null, ayah_to: null })).toEqual(at(2, 2));
    const empty = { surah_from: null, ayah_from: null, surah_to: null, ayah_to: null };
    expect(startPlace(null, empty)).toEqual(at(1, 1));
    expect(startPlace(null, null)).toEqual(at(1, 1));
    expect(endOf({ surah_from: 1, ayah_from: 9, surah_to: null, ayah_to: null })).toBeNull();
  });

  it('turns a picked portion into form fields', () => {
    const range = rangeOf(at(2, 280), at(3, 4));
    expect(ayahFields(range)).toEqual({ surahFrom: 2, ayahFrom: '280', surahTo: 3, ayahTo: '4' });
    expect(ayahFields(rangeOf(at(2, 6), at(2, 9)))).toMatchObject({ surahTo: null, ayahTo: '9' });
    expect(ayahFields(rangeOf(at(2, 6)), true)).toMatchObject({ ayahFrom: '6', ayahTo: '' });
    expect(pageFields(range)).toEqual({ pageFrom: '47', pageTo: '50' });
    expect(typedAyah({ surahFrom: 2, ayahFrom: '7' })).toEqual(at(2, 7));
    expect(typedAyah({ surahFrom: 2, ayahFrom: 'x' })).toBeNull();
    expect(rangeText(surahs, range)).toBe('Al-Baqarah 280 – Surah 3 4 · pages 47–50');
  });
});

describe('the reader (MU-068)', () => {
  it('marks a portion with two taps, in either order, and hands it back', async () => {
    const onPick = jest.fn();
    await render(<QuranReader mode="pick" start={at(2, 6)} surahs={surahs} onPick={onPick} />);
    const person = userEvent.setup();
    expect(screen.getByRole('heading', { name: 'Al-Baqarah' })).toBeOnTheScreen();
    // Two ayahs before the start for context; each page start is marked.
    expect(screen.getByText('page 2 · juz 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Al-Baqarah, ayah 4')).toBeOnTheScreen();
    expect(screen.getByText('page 3')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Use this portion' })).toBeDisabled();

    await person.press(screen.getByRole('button', { name: 'Al-Baqarah, ayah 10' }));
    expect(
      screen.getByText('Now tap the last ayah (where the student stopped).'),
    ).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Al-Baqarah, ayah 6' }));
    expect(screen.getByTestId('quran-selection')).toHaveTextContent('Al-Baqarah 6 – 10 · page 3');
    expect(screen.getByRole('button', { name: 'Al-Baqarah, ayah 8' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Al-Baqarah, ayah 11' })).not.toBeSelected();

    await person.press(screen.getByRole('button', { name: 'Use this portion' }));
    expect(onPick).toHaveBeenCalledWith(rangeOf(at(2, 6), at(2, 10)));
  });

  it('starts again on a third tap, and picks one ayah at a time for a mistake', async () => {
    const onPick = jest.fn();
    await render(
      <QuranReader mode="pick" single start={at(78, 1)} surahs={surahs} onPick={onPick} />,
    );
    const person = userEvent.setup();
    expect(screen.getByText('Tap the ayah.')).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'An-Naba, ayah 2' }));
    await person.press(screen.getByRole('button', { name: 'An-Naba, ayah 4' }));
    expect(screen.getByTestId('quran-selection')).toHaveTextContent('An-Naba 4 · page 582');
    await person.press(screen.getByRole('button', { name: 'Use this portion' }));
    expect(onPick).toHaveBeenCalledWith(rangeOf(at(78, 4)));
  });

  it('goes to a page, a juz, the next surah and earlier ayahs', async () => {
    await render(<QuranReader mode="read" start={at(2, 30)} surahs={surahs} />);
    const person = userEvent.setup();
    expect(screen.queryByLabelText('Al-Baqarah, ayah 27')).toBeNull();
    expect(screen.getByLabelText('Al-Baqarah, ayah 28')).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Earlier ayahs' }));
    expect(screen.getByLabelText('Al-Baqarah, ayah 8')).toBeOnTheScreen();

    await person.type(screen.getByLabelText('Juz (1–30)'), '30');
    await person.press(screen.getByRole('button', { name: 'Go to juz' }));
    expect(screen.getByRole('heading', { name: 'An-Naba' })).toBeOnTheScreen();
    expect(screen.getByText('page 582 · juz 30')).toBeOnTheScreen();

    await person.type(screen.getByLabelText('Page (1–604)'), '604');
    await person.press(screen.getByRole('button', { name: 'Go to page' }));
    expect(screen.getByRole('heading', { name: 'Al-Ikhlas' })).toBeOnTheScreen();
    await person.press(screen.getByRole('button', { name: 'Next surah' }));
    expect(screen.getByRole('heading', { name: 'Surah 113' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Surah 113, ayah 1')).toHaveTextContent(/﴿١﴾$/);
  });

  it('only highlights in read mode, and credits Tanzil', async () => {
    await render(
      <QuranReader
        mode="read"
        start={at(78, 1)}
        surahs={surahs}
        highlight={rangeOf(at(78, 1), at(78, 3))}
      />,
    );
    await userEvent.setup().press(screen.getByLabelText('An-Naba, ayah 5'));
    expect(screen.getByLabelText('An-Naba, ayah 3')).toBeSelected();
    expect(screen.getByLabelText('An-Naba, ayah 5')).not.toBeSelected();
    expect(screen.queryByRole('button', { name: 'Use this portion' })).toBeNull();
    expect(
      screen.getByText('Quran text: Tanzil Project (Uthmani), CC BY 3.0, unchanged.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'tanzil.net' })).toBeOnTheScreen();
  });
});
