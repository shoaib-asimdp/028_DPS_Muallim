import { useState } from 'react';
import { Modal } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { useProgressSummary, useSurahs } from '@/features/progress/api';
import { t } from '@/i18n';
import { useColors } from '@/theme';

import type { Ayah, QuranRange } from './quran';
import { QuranReader } from './QuranReader';
import { startPlace } from './start';

type Props = {
  /** The portion already in the form, if any. */
  current: Ayah | null;
  /** Open after the student's latest lesson in this subject when the form is empty. */
  lastOf?: { studentId: string; subjectId: string | null | undefined };
  single?: boolean;
  /** e.g. "Choose in the Quran, Aisha Khan" in Today's list of students. */
  accessibilityName?: string;
  disabled?: boolean;
  onPick: (range: QuranRange) => void;
};

/** "Choose in the Quran": the reader in pick mode, full screen (MU-068). */
export function QuranPickerButton({
  current,
  lastOf,
  single = false,
  accessibilityName,
  disabled,
  onPick,
}: Props) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const surahs = useSurahs();
  // Only asked for when the reader opens and the form is still empty.
  const summary = useProgressSummary(open && !current && lastOf ? lastOf.studentId : undefined);
  const latest =
    summary.data?.find((item) => item.subject.id === lastOf?.subjectId)?.latest ?? null;
  const waiting = open && !current && Boolean(lastOf) && summary.isPending;
  const label = single ? t('quran.chooseAyah') : t('quran.choose');

  return (
    <>
      <Button
        title={label}
        icon="quran"
        variant="secondary"
        disabled={disabled}
        accessibilityLabel={accessibilityName ? `${label}, ${accessibilityName}` : label}
        onPress={() => setOpen(true)}
      />
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            {open && !waiting ? (
              <QuranReader
                mode="pick"
                single={single}
                start={startPlace(current, latest)}
                surahs={surahs.data ?? []}
                onCancel={() => setOpen(false)}
                onPick={(range) => {
                  setOpen(false);
                  onPick(range);
                }}
              />
            ) : null}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
