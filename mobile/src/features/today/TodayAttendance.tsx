import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui';
import { useClassAttendance, useMarkAttendance } from '@/features/attendance/api';
import {
  ATTENDANCE_STATUSES,
  type AttendanceStatus,
  type ClassRow,
} from '@/features/attendance/types';
import { isConnectionProblem } from '@/features/offline/copy';
import { pendingMarks } from '@/features/offline/outbox';
import { useOutbox } from '@/features/offline/OutboxProvider';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { rowErrors } from './lessons';

const CHOICES = ATTENDANCE_STATUSES.map((value) => ({
  value,
  label: t(`attendance.status.${value}`),
}));

type Marks = Record<string, AttendanceStatus | ''>;
type Message = { text: string; error: boolean } | null;

type ClassMarksProps = {
  date: string;
  students: ClassRow[];
  offline: boolean;
  message: Message;
  setMessage: (message: Message) => void;
};

function ClassMarks({ date, students, offline, message, setMessage }: ClassMarksProps) {
  const save = useMarkAttendance(date);
  const outbox = useOutbox();
  // Marks waiting in the outbox are newer than what the server last said (MU-064).
  const [marks, setMarks] = useState<Marks>(() => {
    const waiting = new Map(pendingMarks(outbox.items, date).map((m) => [m.student_id, m.status]));
    return Object.fromEntries(
      students.map((row) => [row.student_id, waiting.get(row.student_id) ?? row.status ?? '']),
    );
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const marked = students.filter((row) => marks[row.student_id]).length;

  async function submit() {
    setMessage(null);
    const records = students
      .filter((row) => marks[row.student_id])
      .map((row) => ({
        student_id: row.student_id,
        status: marks[row.student_id] as AttendanceStatus,
        remarks: row.remarks,
      }));
    if (!records.length) {
      setMessage({ text: t('today.attendance.noneMarked'), error: true });
      return;
    }
    setErrors({});
    try {
      await save.mutateAsync(records);
      setMessage({ text: t('today.attendance.saved', { count: records.length }), error: false });
    } catch (error) {
      if (isConnectionProblem(error)) {
        await outbox.enqueue({ kind: 'attendance', date, records });
        setMessage({ text: t('offline.attendanceKept'), error: false });
        return;
      }
      if (isApiError(error)) {
        const byStudent = rowErrors(
          error.details,
          records.map((record) => record.student_id),
          'records',
        );
        setErrors(
          Object.fromEntries(
            Object.entries(byStudent).map(([id, fields]) => [id, Object.values(fields)[0]]),
          ),
        );
        setMessage({ text: error.message, error: true });
      } else {
        setMessage({ text: t('error.unexpected'), error: true });
      }
    }
  }

  return (
    <View style={styles.list}>
      {offline ? <AppText color="warning">{t('offline.classListCopy')}</AppText> : null}
      <View style={styles.bar}>
        <AppText color="textMuted">
          {t('today.attendance.marked', { marked, total: students.length })}
        </AppText>
        <Button
          title={t('today.attendance.allPresent')}
          variant="secondary"
          disabled={save.isPending}
          onPress={() =>
            setMarks(Object.fromEntries(students.map((row) => [row.student_id, 'present'])))
          }
        />
      </View>
      {students.map((row) => (
        <Card key={row.student_id}>
          <View testID={`attendance-${row.student_id}`} style={styles.row}>
            <AppText variant="subtitle">{row.full_name}</AppText>
            <ChoiceChips<AttendanceStatus | ''>
              label={t('today.attendance.for', { name: row.full_name })}
              choices={CHOICES}
              value={marks[row.student_id] ?? ''}
              onChange={(status) =>
                setMarks((current) => ({ ...current, [row.student_id]: status }))
              }
              disabled={save.isPending}
            />
            {errors[row.student_id] ? (
              <AppText variant="caption" color="danger" role="alert">
                {errors[row.student_id]}
              </AppText>
            ) : null}
          </View>
        </Card>
      ))}
      {message ? (
        <AppText
          color={message.error ? 'danger' : 'success'}
          role={message.error ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
        >
          {message.text}
        </AppText>
      ) : null}
      <Button
        title={t('today.attendance.save')}
        fullWidth
        loading={save.isPending}
        onPress={() => void submit()}
      />
    </View>
  );
}

/** Mark the whole class for one day (MU-023). */
export function TodayAttendance({ date }: { date: string }) {
  const day = useClassAttendance(date);
  // Kept here: the marks below start again from the server after a save.
  const [message, setMessage] = useState<Message>(null);
  if (day.isPending) {
    return <LoadingState />;
  }
  if (day.isError) {
    return <ErrorState message={day.error.message} onRetry={() => void day.refetch()} />;
  }
  if (!day.data.students.length) {
    return (
      <EmptyState title={t('today.noStudents.title')} message={t('today.noStudents.message')} />
    );
  }
  // Start again from the server's marks whenever they change (after a save).
  return (
    <ClassMarks
      key={day.dataUpdatedAt}
      date={date}
      students={day.data.students}
      offline={Boolean(day.data.offline)}
      message={message}
      setMessage={setMessage}
    />
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  bar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  row: { gap: spacing.sm },
});
