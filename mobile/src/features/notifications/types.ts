export type NotificationType =
  | 'homework_assigned'
  | 'homework_reviewed'
  | 'progress_recorded'
  | 'mistake_recorded'
  | 'mistake_corrected'
  | 'absence_recorded'
  | 'revision_due'
  | 'meeting_invitation'
  | 'general';

export type AppNotification = {
  id: string;
  student_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationPage = {
  items: AppNotification[];
  total: number;
  limit: number;
  offset: number;
};
