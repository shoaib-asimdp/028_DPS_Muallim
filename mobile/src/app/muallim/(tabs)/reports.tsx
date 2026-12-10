import { AppText, Screen } from '@/components/ui';
import { ClassReportView } from '@/features/reports/ClassReportView';
import { t } from '@/i18n';

/** Muallim: the class report (MU-045). */
export default function ReportsTab() {
  return (
    <Screen testID="muallim-reports">
      <AppText variant="title">{t('report.classTitle')}</AppText>
      <ClassReportView />
    </Screen>
  );
}
