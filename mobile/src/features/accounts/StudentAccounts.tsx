import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import { AppText, Button, ErrorState, ListRow, LoadingState, StatusChip } from '@/components/ui';
import type { Student } from '@/features/students/types';
import { WhatsAppButton } from '@/features/whatsapp/WhatsAppButton';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import { useStudentParents, useUnlinkParent } from './api';
import { ManageAccess } from './ManageAccess';
import { accountStatus, confirmAction } from './status';

/** The parents linked to a student (MU-014), with link and unlink. */
export function StudentParents({ student }: { student: Student }) {
  const router = useRouter();
  const parents = useStudentParents(student.id);
  const unlink = useUnlinkParent(student.id);
  const [error, setError] = useState<string | null>(null);

  return (
    <View style={styles.section} testID="student-parents">
      <AppText variant="subtitle">{t('student.parents')}</AppText>
      {parents.isPending ? <LoadingState /> : null}
      {parents.isError ? (
        <ErrorState message={parents.error.message} onRetry={() => void parents.refetch()} />
      ) : null}
      {parents.isSuccess && parents.data.length === 0 ? (
        <AppText color="textMuted">{t('student.parents.none')}</AppText>
      ) : null}
      {parents.data?.map((parent) => (
        <View key={parent.id} style={styles.parent}>
          <ListRow
            title={parent.full_name}
            subtitle={`${t(`relationship.${parent.relationship}`)} · ${parent.login_id}`}
            onPress={() => router.push(`/muallim/parents/${parent.id}`)}
          />
          <WhatsAppButton phone={parent.phone} name={parent.full_name} variant="ghost" />
          <Button
            title={t('student.unlink')}
            variant="ghost"
            accessibilityLabel={t('student.unlink.label', { name: parent.full_name })}
            disabled={unlink.isPending}
            onPress={() =>
              confirmAction(
                t('student.unlink.confirmTitle', { name: parent.full_name }),
                t('student.unlink.confirmMessage', { child: student.full_name }),
                t('student.unlink'),
                () => {
                  setError(null);
                  unlink.mutate(parent.id, {
                    onError: (problem) =>
                      setError(isApiError(problem) ? problem.message : t('error.unexpected')),
                  });
                },
              )
            }
          />
        </View>
      ))}
      {error ? (
        <AppText color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
      <Button
        title={t('student.linkParent')}
        variant="secondary"
        fullWidth
        onPress={() => router.push(`/muallim/students/${student.id}/link-parent`)}
      />
    </View>
  );
}

/** The student's own login (MU-015, MU-016): create, or reset and switch off. */
export function StudentLoginSection({ student }: { student: Student }) {
  const router = useRouter();
  const login = student.login;
  return (
    <View style={styles.section} testID="student-login">
      <AppText variant="subtitle">{t('student.login')}</AppText>
      {login ? (
        <>
          <View style={styles.row}>
            <AppText selectable>{login.login_id}</AppText>
            <StatusChip {...accountStatus(login)} />
          </View>
          <ManageAccess
            userId={login.user_id}
            name={student.full_name}
            loginId={login.login_id}
            isActive={login.is_active}
          />
        </>
      ) : (
        <>
          <AppText color="textMuted">{t('student.login.none')}</AppText>
          <Button
            title={t('student.login.create')}
            variant="secondary"
            fullWidth
            disabled={student.status === 'left'}
            onPress={() => router.push(`/muallim/students/${student.id}/login`)}
          />
          {student.status === 'left' ? (
            <AppText variant="caption" color="textMuted">
              {t('student.login.archived')}
            </AppText>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  parent: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
