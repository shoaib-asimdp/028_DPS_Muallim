import type { StatusTone } from '@/components/ui';
import { t } from '@/i18n';

import type { CorrectionResult, Mistake, MistakeStatus } from './types';

export const STATUS_TONE: Record<MistakeStatus, StatusTone> = {
  open: 'danger',
  improving: 'warning',
  corrected: 'success',
};

export const RESULT_TONE: Record<CorrectionResult, StatusTone> = {
  not_corrected: 'danger',
  improving: 'warning',
  corrected: 'success',
};

/** "Major · Tajweed": severity first, so major mistakes stand out in words. */
export function mistakeHeading(item: Pick<Mistake, 'severity' | 'category'>): string {
  return `${t(`mistake.severity.${item.severity}`)} · ${t(`mistake.category.${item.category}`)}`;
}

/** Still to work on: open or improving. */
export const isOutstanding = (item: Pick<Mistake, 'status'>) => item.status !== 'corrected';
