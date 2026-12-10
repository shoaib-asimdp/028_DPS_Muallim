import { useRouter } from 'expo-router';

import { Button } from '@/components/ui';
import type { ProgressEntry } from '@/features/progress/types';
import { t } from '@/i18n';

import { endOf } from './start';

type Portion = Pick<ProgressEntry, 'surah_from' | 'ayah_from' | 'surah_to' | 'ayah_to'>;

/** "Open in the Quran" for a lesson recorded in ayahs (MU-068); nothing otherwise. */
export function OpenInQuran({ portion }: { portion: Portion }) {
  const router = useRouter();
  const end = endOf(portion);
  if (!portion.surah_from || !portion.ayah_from || !end) {
    return null;
  }
  return (
    <Button
      title={t('quran.open')}
      icon="quran"
      variant="secondary"
      onPress={() =>
        router.push({
          pathname: '/quran',
          params: {
            surah: String(portion.surah_from),
            ayah: String(portion.ayah_from),
            toSurah: String(end.surah),
            toAyah: String(end.ayah),
          },
        })
      }
    />
  );
}
