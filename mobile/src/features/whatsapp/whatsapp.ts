import { Linking } from 'react-native';

/**
 * WhatsApp (MU-075): the Muallim messages a family from the app. Nothing is sent by the
 * app itself: it opens WhatsApp with the chat and, when given, a ready message the Muallim
 * can change before sending. Class links are never put in a message: families open the
 * class from the app (MU-069).
 */

/** Numbers saved without a country code (`0300 1234567`) are taken as Pakistani. */
export const LOCAL_CALLING_CODE = '92';

/**
 * The number as WhatsApp wants it: digits only, with the country code.
 * `+92 300 1234567`, `0092 300 1234567` and `0300-1234567` all give `923001234567`.
 * `null` when it can't be a mobile number (too short or too long).
 */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    // Already international.
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0')) {
    digits = LOCAL_CALLING_CODE + digits.slice(1);
  }
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/** `https://wa.me/<number>?text=…`: opens the WhatsApp app, or WhatsApp Web without it. */
export function whatsappUrl(phone: string, message?: string): string | null {
  const number = whatsappNumber(phone);
  if (!number) {
    return null;
  }
  return message
    ? `https://wa.me/${number}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${number}`;
}

/** Opens the chat; rejects if the number is unusable or the phone can't open it. */
export async function openWhatsApp(phone: string, message?: string): Promise<void> {
  const url = whatsappUrl(phone, message);
  if (!url) {
    throw new Error('not a WhatsApp number');
  }
  await Linking.openURL(url);
}
