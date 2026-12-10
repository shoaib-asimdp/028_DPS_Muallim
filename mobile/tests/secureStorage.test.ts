import * as SecureStore from 'expo-secure-store';

import {
  deleteSecureItem,
  getSecureItem,
  saveSecureItem,
  SecureStorageError,
} from '@/services/secureStorage';

const native = jest.mocked(SecureStore);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('secure storage', () => {
  it('saves, retrieves and deletes a value', async () => {
    await saveSecureItem('muallim.example', 'value-1');
    await expect(getSecureItem('muallim.example')).resolves.toBe('value-1');

    await saveSecureItem('muallim.example', 'value-2');
    await expect(getSecureItem('muallim.example')).resolves.toBe('value-2');

    await deleteSecureItem('muallim.example');
    await expect(getSecureItem('muallim.example')).resolves.toBeNull();
  });

  it('returns null for a key that was never saved', async () => {
    await expect(getSecureItem('missing_key')).resolves.toBeNull();
  });

  it('keeps values on this device only, readable while unlocked', async () => {
    await saveSecureItem('k', 'v');
    expect(native.setItemAsync).toHaveBeenCalledWith('k', 'v', {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  });

  it.each(['', 'has space', 'slash/key', 'émoji'])('rejects the invalid key %p without calling native code', async (key) => {
    await expect(saveSecureItem(key, 'v')).rejects.toBeInstanceOf(SecureStorageError);
    await expect(getSecureItem(key)).rejects.toBeInstanceOf(SecureStorageError);
    expect(native.setItemAsync).not.toHaveBeenCalled();
    expect(native.getItemAsync).not.toHaveBeenCalled();
  });

  it.each([
    ['save', () => saveSecureItem('k', 'secret-value'), 'setItemAsync'],
    ['get', () => getSecureItem('k'), 'getItemAsync'],
    ['delete', () => deleteSecureItem('k'), 'deleteItemAsync'],
  ] as const)('wraps a native %s failure without leaking the value', async (operation, call, fn) => {
    native[fn].mockRejectedValueOnce(new Error('Keystore failure for secret-value'));

    const error = await call().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SecureStorageError);
    expect(error).toMatchObject({ operation, key: 'k' });
    expect(String((error as Error).message)).not.toContain('secret-value');
  });
});
