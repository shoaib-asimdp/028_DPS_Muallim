import { useRouter } from 'expo-router';

import { AppText, IconSquare, ListGroup, ListRow } from '@/components/ui';
import { t } from '@/i18n';

import { QuickActions } from './QuickActions';
import { SectionTitle, StatTile, TileGrid } from './StatTile';
import { activityIcon, activityText, dueDetail } from './text';
import type { MuallimDashboard } from './types';

/** The Muallim's day: class counts that open their screens, then recent work (MU-041). */
export function MuallimOverview({ data }: { data: MuallimDashboard }) {
  const router = useRouter();
  const { students, attendance, homework, revision, mistakes } = data;
  return (
    <>
      <QuickActions />
      <SectionTitle title={t('dash.today')} />
      <TileGrid>
        <StatTile
          testID="tile-students"
          icon="students"
          label={t('dash.students')}
          value={students.active}
          detail={students.paused ? t('dash.paused', { count: students.paused }) : undefined}
          onPress={() => router.push('/muallim/students')}
        />
        <StatTile
          testID="tile-attendance"
          icon="attendance"
          label={t('dash.attendanceToday')}
          value={t('dash.ofTotal', { count: attendance.marked, total: attendance.expected })}
          detail={
            attendance.marked === 0
              ? t('dash.notMarked')
              : attendance.absent
                ? t('dash.absent', { count: attendance.absent })
                : undefined
          }
          attention={attendance.marked < attendance.expected}
          onPress={() => router.push('/muallim/today')}
        />
        <StatTile
          testID="tile-homework"
          icon="homework"
          label={t('dash.homeworkDue')}
          value={homework.today}
          detail={dueDetail(homework)}
          attention={homework.overdue > 0}
          onPress={() => router.push('/muallim/homework')}
        />
        <StatTile
          testID="tile-revision"
          icon="revision"
          label={t('dash.revisionDue')}
          value={revision.today}
          detail={dueDetail(revision)}
          attention={revision.overdue > 0}
          onPress={() => router.push('/muallim/revisions')}
        />
        <StatTile
          testID="tile-mistakes"
          icon="mistakes"
          label={t('dash.majorMistakes')}
          value={mistakes.open_major}
          detail={t('dash.openAll', { count: mistakes.open })}
          attention={mistakes.open_major > 0}
        />
      </TileGrid>
      <ListGroup title={t('dash.recent')}>
        {data.recent.map((item, index) => {
          const text = activityText(item);
          const studentId = item.student_id;
          return (
            <ListRow
              key={`${item.created_at}-${index}`}
              testID={`activity-${index}`}
              title={text.title}
              subtitle={text.subtitle}
              leading={<IconSquare name={activityIcon(item.entity_type)} />}
              onPress={
                studentId
                  ? () =>
                      router.push({
                        pathname: '/muallim/students/[studentId]',
                        params: { studentId },
                      })
                  : undefined
              }
            />
          );
        })}
      </ListGroup>
      {data.recent.length === 0 ? (
        <AppText color="textMuted">{t('dash.recentNone')}</AppText>
      ) : null}
    </>
  );
}
