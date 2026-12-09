/** Shared in-memory replacement for expo-secure-store (see tests/setup.ts). */
export const mockSecureStore = new Map<string, string>();

export const secureStoreModule = {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 7,
  setItemAsync: jest.fn((key: string, value: string) => {
    mockSecureStore.set(key, value);
    return Promise.resolve();
  }),
  getItemAsync: jest.fn((key: string) => Promise.resolve(mockSecureStore.get(key) ?? null)),
  deleteItemAsync: jest.fn((key: string) => {
    mockSecureStore.delete(key);
    return Promise.resolve();
  }),
};
