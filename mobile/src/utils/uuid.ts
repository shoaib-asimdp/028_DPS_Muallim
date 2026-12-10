type RandomSource = { getRandomValues?: (bytes: Uint8Array<ArrayBuffer>) => unknown };

/**
 * A random version-4 UUID for record ids made on the phone (offline lessons, MU-064).
 *
 * Uses the platform's secure random bytes when there are any, and Math.random otherwise:
 * these ids only need to be unique, not secret. No native module, so it also works in
 * Expo Go, which does not include expo-crypto.
 */
export function newId(
  source: RandomSource | undefined = globalThis.crypto as RandomSource | undefined,
): string {
  const bytes = new Uint8Array(new ArrayBuffer(16));
  if (source?.getRandomValues) {
    source.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
