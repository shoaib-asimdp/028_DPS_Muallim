import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, LoadingState } from '@/components/ui';
import { t } from '@/i18n';
import {
  radius,
  spacing,
  useThemedStyles,
  type Palette,
  useColors,
  type ColorToken,
} from '@/theme';
import { addMonths, formatDate, formatMonth, monthStart, todayIso } from '@/utils/dates';

import { useStudentAttendance } from './api';
import { countsText, monthGrid, STATUS_LETTER, STATUS_TONE } from './month';
import type { AttendanceDay } from './types';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const BACKGROUND = {
  success: 'successMuted',
  danger: 'dangerMuted',
  warning: 'warningMuted',
  info: 'infoMuted',
} as const satisfies Record<string, ColorToken>;

function DayCell({ day, record }: { day: string; record: AttendanceDay | undefined }) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const tone = record ? STATUS_TONE[record.status] : null;
  const label = record ? t(`attendance.status.${record.status}`) : t('attendance.notMarked');
  return (
    <View
      testID={`day-${day}`}
      accessible
      accessibilityLabel={`${formatDate(day)}: ${label}`}
      style={[styles.cell, styles.day, tone ? { backgroundColor: colors[BACKGROUND[tone]] } : null]}
    >
      <AppText variant="caption">{Number(day.slice(8))}</AppText>
      {record && tone ? (
        <AppText variant="caption" color={tone} style={styles.letter}>
          {STATUS_LETTER[record.status]}
        </AppText>
      ) : null}
    </View>
  );
}

/** A student's attendance for one month, with counts and rate (MU-023, MU-025). */
export function AttendanceMonth({ studentId }: { studentId: string }) {
  const styles = useThemedStyles(makeStyles);
  const thisMonth = monthStart(todayIso());
  const [month, setMonth] = useState(thisMonth);
  const attendance = useStudentAttendance(studentId, month);
  const byDate = new Map((attendance.data?.days ?? []).map((day) => [day.date, day]));
  const summary = attendance.data?.summary;
  const noted = (attendance.data?.days ?? []).filter((day) => day.remarks);

  return (
    <View style={styles.month} testID="attendance-month">
      <View style={styles.header}>
        <Button
          title={t('attendance.previousMonth')}
          variant="ghost"
          onPress={() => setMonth(addMonths(month, -1))}
        />
        <AppText variant="subtitle" role="heading">
          {formatMonth(month)}
        </AppText>
        <Button
          title={t('attendance.nextMonth')}
          variant="ghost"
          disabled={month >= thisMonth}
          onPress={() => setMonth(addMonths(month, 1))}
        />
      </View>
      {attendance.isPending ? <LoadingState /> : null}
      {attendance.isError ? (
        <ErrorState message={attendance.error.message} onRetry={() => void attendance.refetch()} />
      ) : null}
      {attendance.data ? (
        <>
          <View style={styles.week} importantForAccessibility="no-hide-descendants">
            {WEEKDAYS.map((day) => (
              <AppText key={day} variant="caption" color="textMuted" style={styles.cell}>
                {t(`date.weekday.${day}`)}
              </AppText>
            ))}
          </View>
          {monthGrid(month).map((week) => (
            <View key={week.find(Boolean)} style={styles.week}>
              {week.map((day, index) =>
                day ? (
                  <DayCell key={day} day={day} record={byDate.get(day)} />
                ) : (
                  <View key={`pad-${index}`} style={styles.cell} />
                ),
              )}
            </View>
          ))}
          {summary && summary.marked > 0 ? (
            <View style={styles.summary}>
              <AppText>{countsText(summary)}</AppText>
              <AppText variant="subtitle">
                {t('attendance.rate', { rate: summary.rate ?? 0 })}
              </AppText>
            </View>
          ) : (
            <AppText color="textMuted">{t('attendance.noneThisMonth')}</AppText>
          )}
          {noted.map((day) => (
            <AppText key={day.date} variant="caption" color="textMuted">
              {`${formatDate(day.date)} · ${t(`attendance.status.${day.status}`)} · ${day.remarks}`}
            </AppText>
          ))}
        </>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    month: { gap: spacing.sm },
    header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    week: { flexDirection: 'row', gap: spacing.xs },
    cell: { flex: 1, textAlign: 'center' },
    day: {
      alignItems: 'center',
      aspectRatio: 1,
      borderColor: colors.border,
      borderRadius: radius.input,
      borderWidth: 1,
      justifyContent: 'center',
    },
    letter: { fontWeight: '700' },
    summary: { gap: spacing.xs },
  });
