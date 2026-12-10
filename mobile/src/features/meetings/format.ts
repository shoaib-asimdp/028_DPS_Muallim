import { t } from '@/i18n';

import type { MeetingProvider } from './types';

export function providerName(provider: MeetingProvider): string {
  return t(`meeting.provider.${provider}`);
}

/** `2026-12-10T15:05:00Z` → `20:05` on the phone's clock (24-hour). */
export function timeOf(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) {
    return iso;
  }
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}
