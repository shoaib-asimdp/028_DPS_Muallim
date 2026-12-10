import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { AppText, type IconName } from '@/components/ui';
import { HomeworkRow } from '@/features/homework/HomeworkCard';
import { ProgressRow } from '@/features/progress/ProgressCard';
import { RevisionRow } from '@/features/revision/RevisionCard';
import { t } from '@/i18n';
import { formatDate } from '@/utils/dates';

import { SectionTitle, StatTile, TileGrid } from './StatTile';
import { overdueText } from './text';
import type { ChildDashboard } from './types';

type Reader = 'parent' | 'student';

/** Where each part opens. Students have no attendance screen. */
const ROUTES: Record<
  Reader,
  Record<'lessons' | 'homework' | 'mistakes' | 'revision', Href> & { attendance?: Href }
> = {
  parent: {
    lessons: '/parent/progress',
    homework: '/parent/homework',
    mistakes: '/parent/mistakes',
    revision: '/parent/revision',
    attendance: '/parent/attendance',
  },
  student: {
    lessons: '/student/lessons',
    homework: '/student/homework',
    mistakes: '/student/mistakes',
    revision: '/student/revision',
  },
};

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: IconName;
  children: React.ReactNode;
}) {
  return (
    <View>
      <SectionTitle title={title} icon={icon} />
      {children}
    </View>
  );
}

/** A child's picture for a parent, or a student's own (MU-042, MU-043). */
export function ChildOverview({ data, reader }: { data: ChildDashboard; reader: Reader }) {
  const router = useRouter();
  const go = ROUTES[reader];
  const month = data.attendance_month;
  const attendance = go.attendance;
  return (
    <>
      <TileGrid>
        <StatTile
          testID="tile-lessons"
          icon="lessons"
          label={t('dash.lessons30')}
          value={data.lessons_last_30}
          onPress={() => router.push(go.lessons)}
        />
        <StatTile
          testID="tile-homework"
          icon="homework"
          label={t('dash.homeworkToDo')}
          value={data.homework_pending}
          detail={overdueText(data.homework_overdue)}
          attention={data.homework_overdue > 0}
          onPress={() => router.push(go.homework)}
        />
        <StatTile
          testID="tile-mistakes"
          icon="mistakes"
          label={t('dash.mistakesOpen')}
          value={data.mistakes.open}
          detail={
            data.mistakes.open_major
              ? t('dash.major', { count: data.mistakes.open_major })
              : undefined
          }
          attention={data.mistakes.open_major > 0}
          onPress={() => router.push(go.mistakes)}
        />
        <StatTile
          testID="tile-attendance"
          icon="attendance"
          label={t('dash.attendanceMonth')}
          value={month.rate === null ? t('dash.noneYet') : `${month.rate}%`}
          detail={month.absent ? t('dash.absent', { count: month.absent }) : undefined}
          attention={month.absent > 0}
          onPress={attendance ? () => router.push(attendance) : undefined}
        />
        <StatTile
          testID="tile-revision"
          icon="revision"
          label={t('dash.revisionOverdue')}
          value={data.revision_overdue}
          detail={
            data.next_revision[0]
              ? t('dash.next', { date: formatDate(data.next_revision[0].scheduled_for) })
              : undefined
          }
          attention={data.revision_overdue > 0}
          onPress={() => router.push(go.revision)}
        />
      </TileGrid>
      <Section title={t('dash.latestLessons')} icon="lessons">
        {data.latest_lessons.length === 0 ? (
          <AppText color="textMuted">{t('dash.noLessons')}</AppText>
        ) : null}
        {data.latest_lessons.map((entry) => (
          <ProgressRow key={entry.id} entry={entry} onPress={() => router.push(go.lessons)} />
        ))}
      </Section>
      <Section title={t('dash.nextHomework')} icon="homework">
        {data.next_homework.length === 0 ? (
          <AppText color="textMuted">{t('dash.noHomework')}</AppText>
        ) : null}
        {data.next_homework.map((item) => (
          <HomeworkRow key={item.id} item={item} onPress={() => router.push(go.homework)} />
        ))}
      </Section>
      <Section title={t('dash.nextRevision')} icon="revision">
        {data.next_revision.length === 0 ? (
          <AppText color="textMuted">{t('dash.noRevision')}</AppText>
        ) : null}
        {data.next_revision.map((item) => (
          <RevisionRow key={item.id} item={item} onPress={() => router.push(go.revision)} />
        ))}
      </Section>
    </>
  );
}
