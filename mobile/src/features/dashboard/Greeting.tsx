import { useAuth } from '@/auth';
import { HomeHero } from '@/components/ui';
import { t, type StringKey } from '@/i18n';
import { formatDate, todayIso } from '@/utils/dates';

/** The welcome card: whose home this is, a greeting by first name, today's date (MU-074). */
export function Greeting({ title }: { title: StringKey }) {
  const { user } = useAuth();
  const first = user?.full_name.trim().split(/\s+/)[0] ?? '';
  return (
    <HomeHero
      eyebrow={t(title)}
      title={t('home.greeting', { name: first })}
      subtitle={formatDate(todayIso())}
    />
  );
}
