import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { isApiError } from '@/api';
import { useAuth } from '@/auth';

import { inAppMeetingUrl } from './format';
import type { Invitation, MeetingRoom, MeetingRoomInput } from './types';

/** How often an open screen checks for a class (a push also refreshes it at once). */
export const INVITATION_REFRESH_MS = 30_000;

export const meetingKeys = {
  all: ['meetings'] as const,
  room: (studentId: string) => ['meetings', 'room', studentId] as const,
  open: (studentId: string) => ['meetings', 'open', studentId] as const,
  mine: ['meetings', 'mine'] as const,
};

/** The student's saved link, or null (Muallim). */
export function useMeetingRoom(studentId: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: meetingKeys.room(studentId),
    queryFn: ({ signal }) =>
      request<MeetingRoom | null>('GET', `/students/${studentId}/meeting-room`, { signal }),
  });
}

/** The student's open invitation, or null. */
export function useOpenInvitation(studentId: string) {
  const { request } = useAuth();
  return useQuery({
    queryKey: meetingKeys.open(studentId),
    refetchInterval: INVITATION_REFRESH_MS,
    queryFn: ({ signal }) =>
      request<Invitation | null>('GET', `/students/${studentId}/meeting-invitations/open`, {
        signal,
      }),
  });
}

/** Open classes for the signed-in student, or a parent's children. */
export function useMyInvitations(enabled = true) {
  const { request } = useAuth();
  return useQuery({
    queryKey: meetingKeys.mine,
    enabled,
    refetchInterval: INVITATION_REFRESH_MS,
    queryFn: ({ signal }) => request<Invitation[]>('GET', '/meeting-invitations/open', { signal }),
  });
}

function useMeetingMutation<V, R>(
  run: (request: ReturnType<typeof useAuth>['request'], value: V) => Promise<R>,
) {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(request, value),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: meetingKeys.all }),
  });
}

export function useSaveMeetingRoom(studentId: string) {
  return useMeetingMutation<MeetingRoomInput, MeetingRoom>((request, body) =>
    request<MeetingRoom>('PUT', `/students/${studentId}/meeting-room`, { body }),
  );
}

export function useRemoveMeetingRoom(studentId: string) {
  return useMeetingMutation<void, void>((request) =>
    request<void>('DELETE', `/students/${studentId}/meeting-room`),
  );
}

export function useSendInvitation(studentId: string) {
  return useMeetingMutation<number, Invitation>((request, minutes) =>
    request<Invitation>('POST', `/students/${studentId}/meeting-invitations`, {
      body: { minutes },
    }),
  );
}

export function useEndInvitation(studentId: string) {
  return useMeetingMutation<string, Invitation>((request, id) =>
    request<Invitation>('POST', `/students/${studentId}/meeting-invitations/${id}/end`),
  );
}

/**
 * Opens the meeting inside the app (MU-077): a browser panel over Muallim (Safari View
 * Controller on iOS, a Custom Tab in Muallim's own task on Android) with *Done* to come back.
 * Zoom opens its join-from-browser page so the class runs in the panel, not the Zoom app.
 *
 * It returns once the panel is asked to open, not when it closes (on iOS the browser's
 * promise waits for *Done*, i.e. the whole class). Without an in-app browser, the link
 * opens the usual way (the Zoom or Meet app, or the phone's browser).
 */
export function openMeeting(url: string): Promise<void> {
  WebBrowser.openBrowserAsync(inAppMeetingUrl(url), {
    createTask: false,
    showInRecents: false,
    dismissButtonStyle: 'done',
    enableBarCollapsing: true,
  }).catch(() => Linking.openURL(url).catch(() => undefined));
  return Promise.resolve();
}

/**
 * Join: tell the Muallim, then open the meeting. If the class has just ended, nothing opens
 * and the error is thrown (the card then disappears on refresh).
 */
export function useJoinClass() {
  return useMeetingMutation<Invitation, void>(async (request, item) => {
    try {
      await request<Invitation>(
        'POST',
        `/students/${item.student_id}/meeting-invitations/${item.id}/joined`,
      );
    } catch (error) {
      // Only a closed class stops the join; a network hiccup should not.
      if (isApiError(error) && (error.status === 409 || error.status === 404)) {
        throw error;
      }
    }
    await openMeeting(item.join_url);
  });
}

/** What happened when a class was started (MU-076). */
export type StartResult = { invited: boolean; problem?: unknown };

/**
 * Start class (MU-076): the Muallim goes straight into the student's own meeting. The
 * student is invited first (for `minutes`) unless an invitation is already open; if the
 * invitation can't be sent, the meeting still opens and the problem is returned.
 */
export function useStartClass(studentId: string) {
  return useMeetingMutation<number, StartResult>(async (request, minutes) => {
    const room = await request<MeetingRoom | null>('GET', `/students/${studentId}/meeting-room`);
    if (!room) {
      throw new Error('no meeting link');
    }
    let result: StartResult = { invited: true };
    const open = await request<Invitation | null>(
      'GET',
      `/students/${studentId}/meeting-invitations/open`,
    );
    if (!open) {
      try {
        await request<Invitation>('POST', `/students/${studentId}/meeting-invitations`, {
          body: { minutes },
        });
      } catch (problem) {
        result = { invited: false, problem };
      }
    }
    await openMeeting(room.join_url);
    return result;
  });
}
