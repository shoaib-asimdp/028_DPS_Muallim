import type { Brand } from '@/components/ui';
import { t } from '@/i18n';

import type { MeetingProvider } from './types';

/** Each meeting app's logo (MU-075). */
export const PROVIDER_BRAND: Record<MeetingProvider, Brand> = {
  zoom: 'zoom',
  google_meet: 'googlemeet',
};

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

/**
 * The student's fixed meeting, as people read it (MU-076): a Zoom meeting ID in groups
 * (`812 3456 7890`), a Zoom personal link name, or a Meet code (`abc-defg-hij`).
 */
export function meetingId(joinUrl: string): string | null {
  let path: string;
  try {
    path = new URL(joinUrl).pathname;
  } catch {
    return null;
  }
  const zoom = /\/j\/(\d{9,11})\/?$/.exec(path);
  if (zoom) {
    const digits = zoom[1];
    const sizes = digits.length === 11 ? [3, 4, 4] : digits.length === 10 ? [3, 3, 4] : [3, 3, 3];
    const groups: string[] = [];
    let at = 0;
    for (const size of sizes) {
      groups.push(digits.slice(at, at + size));
      at += size;
    }
    return t('meeting.id', { id: groups.join(' ') });
  }
  const personal = /\/my\/([A-Za-z0-9._-]+)\/?$/.exec(path);
  if (personal) {
    return t('meeting.personal', { id: personal[1] });
  }
  const meet = /^\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?$/.exec(path);
  return meet ? t('meeting.code', { id: meet[1] }) : null;
}

/**
 * The address to open inside the app (MU-077). A Zoom meeting link (`…zoom.us/j/<id>`)
 * becomes Zoom's join-from-browser page (`…zoom.us/wc/join/<id>`), keeping the passcode,
 * so the class runs in the in-app browser rather than handing off to the Zoom app.
 * Google Meet and Zoom personal links are opened as they are.
 */
export function inAppMeetingUrl(joinUrl: string): string {
  let url: URL;
  try {
    url = new URL(joinUrl);
  } catch {
    return joinUrl;
  }
  const zoom = /^\/j\/(\d{9,11})\/?$/.exec(url.pathname);
  if (!zoom || !/(^|\.)zoom\.us$/.test(url.hostname)) {
    return joinUrl;
  }
  url.pathname = `/wc/join/${zoom[1]}`;
  return url.toString();
}
