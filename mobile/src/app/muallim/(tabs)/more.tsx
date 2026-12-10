import { useRouter } from 'expo-router';

import { useAuth } from '@/auth';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { t } from '@/i18n';
import { AccountActions } from '@/navigation/AccountActions';

/** Muallim's More tab: teaching setup and account actions. */
export default function MoreTab() {
  const { user } = useAuth();
  const router = useRouter();
  return (
    <Screen testID="muallim-more">
      <Card>
        <AppText variant="title">{user?.full_name}</AppText>
        <AppText color="textMuted">{user?.login_id}</AppText>
      </Card>
      <AppText variant="subtitle">{t('more.teaching')}</AppText>
      <Button
        title={t('homework.dueTitle')}
        variant="secondary"
        fullWidth
        onPress={() => router.push('/muallim/homework')}
      />
      <Button
        title={t('revision.dueTitle')}
        variant="secondary"
        fullWidth
        onPress={() => router.push('/muallim/revisions')}
      />
      <Button
        title={t('parents.title')}
        variant="secondary"
        fullWidth
        onPress={() => router.push('/muallim/parents')}
      />
      <Button
        title={t('subjects.title')}
        variant="secondary"
        fullWidth
        onPress={() => router.push('/muallim/subjects')}
      />
      <Button
        title={t('books.title')}
        variant="secondary"
        fullWidth
        onPress={() => router.push('/muallim/books')}
      />
      <AppText variant="subtitle">{t('more.account')}</AppText>
      <AccountActions />
    </Screen>
  );
}
