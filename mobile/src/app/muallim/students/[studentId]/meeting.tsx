import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { isApiError } from '@/api';
import {
  AppText,
  BrandLogo,
  Button,
  Card,
  ChoiceChips,
  ErrorState,
  LoadingState,
  Screen,
  TextField,
} from '@/components/ui';
import { useMeetingRoom, useRemoveMeetingRoom, useSaveMeetingRoom } from '@/features/meetings/api';
import { PROVIDER_BRAND, providerName } from '@/features/meetings/format';
import { PROVIDERS, type MeetingProvider, type MeetingRoom } from '@/features/meetings/types';
import { useStudent } from '@/features/students/api';
import { t } from '@/i18n';
import { useLeave } from '@/navigation/useLeave';

function LinkForm({
  studentId,
  name,
  room,
  onDone,
}: {
  studentId: string;
  name: string;
  room: MeetingRoom | null;
  onDone: () => void;
}) {
  const save = useSaveMeetingRoom(studentId);
  const remove = useRemoveMeetingRoom(studentId);
  const [provider, setProvider] = useState<MeetingProvider>(room?.provider ?? 'zoom');
  const [link, setLink] = useState(room?.join_url ?? '');
  const [linkError, setLinkError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const busy = save.isPending || remove.isPending;

  const failed = (problem: unknown) => {
    if (isApiError(problem)) {
      setLinkError(problem.fieldErrors().join_url);
      setFormError(problem.message);
    } else {
      setFormError(t('error.unexpected'));
    }
  };

  function submit() {
    setLinkError(undefined);
    setFormError(null);
    if (!link.trim()) {
      setLinkError(t('meeting.link.required'));
      return;
    }
    save.mutate({ provider, join_url: link.trim() }, { onSuccess: onDone, onError: failed });
  }

  function confirmRemove() {
    Alert.alert(t('meeting.remove.confirmTitle', { name }), t('meeting.remove.confirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('meeting.remove'),
        style: 'destructive',
        onPress: () => remove.mutate(undefined, { onSuccess: onDone, onError: failed }),
      },
    ]);
  }

  return (
    <Card>
      <ChoiceChips
        label={t('meeting.provider')}
        choices={PROVIDERS.map((value) => ({
          value,
          label: providerName(value),
          leading: <BrandLogo brand={PROVIDER_BRAND[value]} height={value === 'zoom' ? 14 : 20} />,
        }))}
        value={provider}
        onChange={setProvider}
        disabled={busy}
      />
      <TextField
        label={t('meeting.link')}
        helperText={t(`meeting.link.help.${provider}`)}
        value={link}
        onChangeText={setLink}
        error={linkError}
        editable={!busy}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        maxLength={500}
      />
      <AppText variant="caption" color="textMuted">
        {t(`meeting.privacy.${provider}`)}
      </AppText>
      {formError ? (
        <AppText color="danger" role="alert">
          {formError}
        </AppText>
      ) : null}
      <Button
        title={t('common.save')}
        fullWidth
        loading={save.isPending}
        disabled={busy}
        onPress={submit}
      />
      {room ? (
        <Button
          title={t('meeting.remove')}
          variant="danger"
          fullWidth
          loading={remove.isPending}
          disabled={busy}
          onPress={confirmRemove}
        />
      ) : null}
      <Button
        title={t('common.cancel')}
        variant="secondary"
        fullWidth
        disabled={busy}
        onPress={onDone}
      />
    </Card>
  );
}

/** A student's own Zoom or Google Meet link (MU-069). */
export default function MeetingLinkScreen() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const leave = useLeave(`/muallim/students/${studentId}`);
  const student = useStudent(studentId);
  const room = useMeetingRoom(studentId);
  const name = student.data?.full_name ?? '';
  return (
    <Screen testID="meeting-link">
      <Stack.Screen
        options={{ title: name ? t('meeting.linkFor', { name }) : t('meeting.title') }}
      />
      {room.isPending ? <LoadingState /> : null}
      {room.isError ? (
        <ErrorState message={room.error.message} onRetry={() => void room.refetch()} />
      ) : null}
      {room.isSuccess ? (
        <LinkForm studentId={studentId} name={name} room={room.data} onDone={() => leave()} />
      ) : null}
    </Screen>
  );
}
