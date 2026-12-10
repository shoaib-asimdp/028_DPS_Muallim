import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  BrandLogo,
  Button,
  Card,
  ChoiceChips,
  ErrorState,
  LoadingState,
  StatusChip,
} from '@/components/ui';
import type { Student } from '@/features/students/types';
import { classOpenMessage } from '@/features/whatsapp/messages';
import { ParentsWhatsApp } from '@/features/whatsapp/WhatsAppButton';
import { t } from '@/i18n';
import { spacing, useColors } from '@/theme';

import {
  useEndInvitation,
  useMeetingRoom,
  useOpenInvitation,
  useSendInvitation,
  useStartClass,
} from './api';
import { meetingId, PROVIDER_BRAND, providerName, timeOf } from './format';
import { notInvitedText, startFailedText } from './StartClass';

const LENGTHS = ['30', '60', '90', '120'] as const;
type Length = (typeof LENGTHS)[number];

/** The student screen's online class section (MU-069, Muallim). */
export function StudentMeeting({ student }: { student: Student }) {
  const router = useRouter();
  const colors = useColors();
  const room = useMeetingRoom(student.id);
  const open = useOpenInvitation(student.id);
  const send = useSendInvitation(student.id);
  const end = useEndInvitation(student.id);
  const start = useStartClass(student.id);
  const [length, setLength] = useState<Length>('60');
  const [error, setError] = useState<string | null>(null);
  const archived = student.status === 'left';
  const linkScreen = `/muallim/students/${student.id}/meeting` as const;
  const invitation = open.data ?? null;
  const busy = send.isPending || end.isPending || start.isPending;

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
              fullWidth
              onPress={() => router.push(linkScreen)}
            />
          ) : null}
        </>
      ) : null}
      {room.data ? (
        <>
          <View style={styles.provider}>
            <BrandLogo brand={PROVIDER_BRAND[room.data.provider]} height={22} />
            <View style={styles.providerText}>
              <AppText color="textMuted">
                {t('meeting.linkOf', { provider: providerName(room.data.provider) })}
              </AppText>
              {meetingId(room.data.join_url) ? (
                <AppText variant="label" selectable testID="meeting-id">
                  {meetingId(room.data.join_url)}
                </AppText>
              ) : null}
            </View>
          </View>
          {!archived && !invitation ? (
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
          ) : null}
          {!archived ? (
            <>
              <Button
                title={t('meeting.start', { provider: providerName(room.data.provider) })}
                leading={
                  <BrandLogo
                    brand={PROVIDER_BRAND[room.data.provider]}
                    height={18}
                    color={colors.onPrimary}
                  />
                }
                fullWidth
                loading={start.isPending}
                disabled={busy && !start.isPending}
                onPress={() => {
                  setError(null);
                  start.mutate(Number(length), {
                    onSuccess: (result) => setError(notInvitedText(result, student.full_name)),
                    onError: (problem) => setError(startFailedText(problem)),
                  });
                }}
              />
              {!invitation ? (
                <AppText variant="caption" color="textMuted">
                  {t('meeting.startHint', { name: student.full_name, minutes: length })}
                </AppText>
              ) : null}
            </>
          ) : null}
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
              <ParentsWhatsApp
                studentId={student.id}
                title={(name) => t('whatsapp.tellParent', { name })}
                message={classOpenMessage(
                  student.full_name,
                  providerName(invitation.provider),
                  timeOf(invitation.expires_at),
                )}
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
              <Button
                title={t('meeting.invite')}
                accessibilityLabel={t('meeting.inviteLabel', { name: student.full_name })}
                variant="secondary"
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
  provider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  providerText: { flex: 1, gap: 2 },
});
