import { useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components/ui';
import { useSurahs } from '@/features/progress/api';
import { isAyah, rangeOf, type Ayah } from '@/features/quran/quran';
import { QuranReader } from '@/features/quran/QuranReader';

function place(surah: string | undefined, ayah: string | undefined): Ayah | null {
  const found = { surah: Number(surah), ayah: Number(ayah) };
  return isAyah(found) ? found : null;
}

/** The Quran for anyone signed in, opened at a lesson with its ayahs highlighted (MU-068). */
export default function QuranScreen() {
  const params = useLocalSearchParams<{
    surah?: string;
    ayah?: string;
    toSurah?: string;
    toAyah?: string;
  }>();
  const surahs = useSurahs();
  const from = place(params.surah, params.ayah);
  const to = place(params.toSurah, params.toAyah);
  return (
    <Screen scroll={false} testID="quran-screen">
      <QuranReader
        mode="read"
        start={from ?? { surah: 1, ayah: 1 }}
        highlight={from ? rangeOf(from, to ?? from) : null}
        surahs={surahs.data ?? []}
      />
    </Screen>
  );
}
