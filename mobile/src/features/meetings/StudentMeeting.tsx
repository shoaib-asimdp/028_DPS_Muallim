import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  ErrorState,
  LoadingState,
  StatusChip,
} from '@/components/ui';
import type { Student } from '@/features/students/types';
import { t } from '@/i18n';
import { spacing } from '@/theme';

import {
  openMeeting,
  useEndInvitation,
  useMeetingRoom,
  useOpenInvitation,
  useSendInvitation,
} from './api';
import { providerName, timeOf } from './format';

const LENGTHS = ['30', '60', '90', '120'] as const;
type Length = (typeof LENGTHS)[number];

/** The student screen's online class section (MU-069, Muallim). */
export function StudentMeeting({ student }: { student: Student }) {
  const router = useRouter();
  const room = useMeetingRoom(student.id);
  const open = useOpenInvitation(student.id);
  const send = useSendInvitation(student.id);
  const end = useEndInvitation(student.id);
  const [length, setLength] = useState<Length>('60');
  const [error, setError] = useState<string | null>(null);
  const archived = student.status === 'left';
  const linkScreen = `/muallim/students/${student.id}/meeting` as const;
  const invitation = open.data ?? null;
  const busy = send.isPending || end.isPending;

  const failed = (problem: unknown) =>
    setError(isApiError(problem) ? problem.message : t('error.unexpected'));

  return (
    <View style={styles.section} testID="student-meeting">
      <AppText variant="subtitle">{t('meeting.title')}</AppText>
      {room.isPending ? <LoadingState /> : null}
      {room.isError ? (
        <ErrorState message={room.error.message} onRetry={() => void room.refetch()} />
      ) : null}
      {room.isSuccess && !room.data ? (
        <>
          <AppText color="textMuted">{t('meeting.none')}</AppText>
          {!archived ? (
            <Button
              title={t('meeting.addLink')}
              icon="link"
              fullWidth
              onPress={() => router.push(linkScreen)}
            />
          ) : null}
        </>
      ) : null}
      {room.data ? (
        <>
          <AppText color="textMuted">
            {t('meeting.linkOf', { provider: providerName(room.data.provider) })}
          </AppText>
          {invitation ? (
            <Card>
              <View style={styles.row}>
                <StatusChip label={t('meeting.open')} tone="success" />
                <StatusChip
                  label={
                    invitation.joined_at
                      ? t('meeting.joinedAt', { time: timeOf(invitation.joined_at) })
                      : t('meeting.notJoined')
                  }
                  tone={invitation.joined_at ? 'success' : 'warning'}
                />
              </View>
              <AppText>
                {t('meeting.openUntil', {
                  name: student.full_name,
                  time: timeOf(invitation.expires_at),
                })}
              </AppText>
              <Button
                title={t('meeting.start', { provider: providerName(invitation.provider) })}
                icon="video"
                fullWidth
                onPress={() => void openMeeting(invitation.join_url).catch(failed)}
              />
              <Button
                title={t('meeting.end')}
                variant="secondary"
                fullWidth
                loading={end.isPending}
                disabled={busy}
                onPress={() => {
                  setError(null);
                  end.mutate(invitation.id, { onError: failed });
                }}
              />
            </Card>
          ) : null}
          {!archived && !invitation ? (
            <>
              <ChoiceChips
                label={t('meeting.length')}
                choices={LENGTHS.map((value) => ({
                  value,
                  label: t('meeting.minutes', { minutes: value }),
                }))}
                value={length}
                onChange={setLength}
                disabled={busy}
              />
              <Button
                title={t('meeting.invite')}
                icon="send"
                accessibilityLabel={t('meeting.inviteLabel', { name: student.full_name })}
                fullWidth
                loading={send.isPending}
                disabled={busy || open.isPending}
                onPress={() => {
                  setError(null);
                  send.mutate(Number(length), { onError: failed });
                }}
              />
            </>
          ) : null}
          {!archived ? (
            <Button
              title={t('meeting.changeLink')}
              icon="edit"
              variant="ghost"
              fullWidth
              onPress={() => router.push(linkScreen)}
            />
          ) : null}
        </>
      ) : null}
      {error ? (
        <AppText color="danger" role="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
