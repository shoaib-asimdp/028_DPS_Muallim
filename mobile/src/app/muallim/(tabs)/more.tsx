import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { AppText, Card, IconBadge, ListRow, Screen, type IconName } from '@/components/ui';
import { t, type StringKey } from '@/i18n';
import { AccountActions } from '@/navigation/AccountActions';
import { spacing } from '@/theme';

const TEACHING: { title: StringKey; icon: IconName; href: Href }[] = [
  { title: 'homework.dueTitle', icon: 'homework', href: '/muallim/homework' },
  { title: 'revision.dueTitle', icon: 'revision', href: '/muallim/revisions' },
  { title: 'parents.title', icon: 'parents', href: '/muallim/parents' },
  { title: 'subjects.title', icon: 'subjects', href: '/muallim/subjects' },
  { title: 'books.title', icon: 'books', href: '/muallim/books' },
];

/** Muallim's More tab: teaching setup as a menu, then account actions (MU-071). */
export default function MoreTab() {
  const { user } = useAuth();
  const router = useRouter();
  return (
    <Screen testID="muallim-more">
      <Card>
        <View style={styles.profile}>
          <IconBadge name="profile" size={52} />
          <View style={styles.name}>
            <AppText variant="title">{user?.full_name}</AppText>
            <AppText color="textMuted">{user?.login_id}</AppText>
          </View>
        </View>
      </Card>
      <AppText variant="subtitle">{t('more.teaching')}</AppText>
      <View style={styles.menu}>
        {TEACHING.map((item) => (
          <ListRow
            key={item.title}
            title={t(item.title)}
            icon={item.icon}
            onPress={() => router.push(item.href)}
          />
        ))}
      </View>
      <AppText variant="subtitle">{t('more.account')}</AppText>
      <AccountActions />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { flex: 1, gap: spacing.xs },
  menu: { gap: spacing.sm },
});
