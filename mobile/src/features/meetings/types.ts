export type MeetingProvider = 'zoom' | 'google_meet';

export const PROVIDERS: MeetingProvider[] = ['zoom', 'google_meet'];

/** A student's own meeting link (Muallim only). */
export type MeetingRoom = {
  student_id: string;
  provider: MeetingProvider;
  join_url: string;
  updated_at: string;
};

export type MeetingRoomInput = { provider: MeetingProvider; join_url: string };

/** An open class for one student; the family sees it only while it is open. */
export type Invitation = {
  id: string;
  student_id: string;
  student_name: string;
  provider: MeetingProvider;
  join_url: string;
  sent_at: string;
  expires_at: string;
  joined_at: string | null;
  /** Muallim only. */
  ended_at?: string | null;
  joined_by_name?: string | null;
};
