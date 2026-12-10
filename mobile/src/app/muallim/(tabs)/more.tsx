import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { AppText, Avatar, ListGroup, ListRow, Screen } from '@/components/ui';
import { t, type StringKey } from '@/i18n';
import { AccountActions } from '@/navigation/AccountActions';
import { spacing } from '@/theme';

const TEACHING: { title: StringKey; href: Href }[] = [
  { title: 'homework.dueTitle', href: '/muallim/homework' },
  { title: 'revision.dueTitle', href: '/muallim/revisions' },
  { title: 'parents.title', href: '/muallim/parents' },
  { title: 'subjects.title', href: '/muallim/subjects' },
  { title: 'books.title', href: '/muallim/books' },
];

/** Muallim's More tab: who is signed in, teaching setup as a menu, then account actions. */
export default function MoreTab() {
  const { user } = useAuth();
  const router = useRouter();
  return (
    <Screen testID="muallim-more">
      <View style={styles.profile}>
        <Avatar name={user?.full_name ?? ''} size={56} />
        <View style={styles.name}>
          <AppText variant="title">{user?.full_name}</AppText>
          <AppText color="textMuted">{user?.login_id}</AppText>
        </View>
      </View>
      <ListGroup title={t('more.teaching')}>
        {TEACHING.map((item) => (
          <ListRow key={item.title} title={t(item.title)} onPress={() => router.push(item.href)} />
        ))}
      </ListGroup>
      <AppText variant="label" color="textMuted" role="heading">
        {t('more.account')}
      </AppText>
      <AccountActions />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { flex: 1, gap: 2 },
});
