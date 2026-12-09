import * as SecureStore from 'expo-secure-store';

/**
 * Encrypted key-value storage (iOS Keychain / Android Keystore) for small secrets such as
 * the tokens the authentication stories will store. There is deliberately no fallback to
 * AsyncStorage or any other plain storage: if secure storage fails, the caller must treat
 * the value as missing (for tokens: sign the user in again). Never store passwords here.
 *
 * Values are kept on this device only (not in iCloud/device backups) and are readable
 * while the device is unlocked.
 */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** SecureStore accepts only alphanumerics, ".", "-" and "_" in keys. */
const KEY_PATTERN = /^[A-Za-z0-9._-]+$/;

export type SecureStorageOperation = 'save' | 'get' | 'delete';

/** Failure of a secure storage call. Never contains the stored value. */
export class SecureStorageError extends Error {
  readonly operation: SecureStorageOperation;
  readonly key: string;

  constructor(operation: SecureStorageOperation, key: string, message: string) {
    super(message);
    this.name = 'SecureStorageError';
    this.operation = operation;
    this.key = key;
  }
}

function assertValidKey(operation: SecureStorageOperation, key: string): void {
  if (!KEY_PATTERN.test(key)) {
    throw new SecureStorageError(
      operation,
      key,
      'Secure storage keys may only contain letters, digits, ".", "-" and "_".',
    );
  }
}

async function run<T>(
  operation: SecureStorageOperation,
  key: string,
  action: () => Promise<T>,
): Promise<T> {
  assertValidKey(operation, key);
  try {
    return await action();
  } catch {
    // The native error is dropped on purpose: it may echo arguments, including the value.
    throw new SecureStorageError(operation, key, `Secure storage could not ${operation} "${key}".`);
  }
}

/** Save (or replace) a string value. */
export function saveSecureItem(key: string, value: string): Promise<void> {
  return run('save', key, () => SecureStore.setItemAsync(key, value, OPTIONS));
}

/** Read a string value; resolves to null when nothing is stored under the key. */
export function getSecureItem(key: string): Promise<string | null> {
  return run('get', key, () => SecureStore.getItemAsync(key, OPTIONS));
}

/** Remove a value. Removing a key that does not exist succeeds. */
export function deleteSecureItem(key: string): Promise<void> {
  return run('delete', key, () => SecureStore.deleteItemAsync(key, OPTIONS));
}
