import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ChoiceChips, Screen } from '@/components/ui';
import { OutboxPanel } from '@/features/offline/OutboxPanel';
import { TodayAttendance } from '@/features/today/TodayAttendance';
import { TodayLessons } from '@/features/today/TodayLessons';
import { t } from '@/i18n';
import { addDays, formatDate, todayIso } from '@/utils/dates';

type TodayView = 'attendance' | 'lessons';

/** The Muallim's daily entry (MU-021, MU-023): attendance, then lessons, for one date. */
export default function TodayTab() {
  const today = todayIso();
  const [date, setDate] = useState(today);
  const [view, setView] = useState<TodayView>('attendance');

  return (
    <Screen testID="muallim-today">
      <OutboxPanel />
      <View style={styles.dateBar}>
        <Button
          title={t('today.previousDay')}
          variant="ghost"
          onPress={() => setDate(addDays(date, -1))}
        />
        <AppText variant="subtitle" role="heading">
          {date === today ? t('today.todayIs', { date: formatDate(date) }) : formatDate(date)}
        </AppText>
        <Button
          title={t('today.nextDay')}
          variant="ghost"
          disabled={date >= today}
          onPress={() => setDate(addDays(date, 1))}
        />
      </View>
      <ChoiceChips<TodayView>
        label={t('today.view')}
        choices={[
          { value: 'attendance', label: t('today.attendance') },
          { value: 'lessons', label: t('today.lessons') },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'attendance' ? (
        <TodayAttendance key={date} date={date} />
      ) : (
        <TodayLessons key={date} date={date} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dateBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
});
