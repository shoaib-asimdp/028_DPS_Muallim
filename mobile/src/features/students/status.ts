import type { StatusTone } from '@/components/ui';
import { t } from '@/i18n';

import type { StudentStatus } from './types';

export const STATUS_TONE: Record<StudentStatus, StatusTone> = {
  active: 'success',
  paused: 'warning',
  left: 'neutral',
};

export function statusLabel(status: StudentStatus): string {
  return t(`student.status.${status}`);
}
