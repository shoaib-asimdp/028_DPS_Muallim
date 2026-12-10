// Safe-area insets for tests: the library's own Jest mock (its exports live on `default`).
jest.mock(
  'react-native-safe-area-context',
  () =>
    (
      jest.requireActual('react-native-safe-area-context/jest/mock') as {
        default: Record<string, unknown>;
      }
    ).default,
);

// In-memory stand-in for the native Keychain/Keystore. Tests can inspect or seed it via
// `mockSecureStore` from tests/secureStoreMock.ts; it is cleared before every test.
jest.mock('expo-secure-store', () => jest.requireActual('./secureStoreMock').secureStoreModule);

beforeEach(() => {
  (jest.requireActual('./secureStoreMock') as typeof import('./secureStoreMock')).mockSecureStore.clear();
});

// Device storage for offline data (MU-064): the library's in-memory Jest mock, emptied
// before every test.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => jest.requireActual('./netInfoMock').netInfoModule);

beforeEach(async () => {
  const storage = jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock') as {
    clear: () => Promise<void>;
  };
  await storage.clear();
  (jest.requireActual('./netInfoMock') as typeof import('./netInfoMock')).resetNetInfo();
});

// expo-crypto's native UUID is not available under Jest; use Node's (MU-064 lesson ids).
jest.mock('expo-crypto', () => ({
  ...jest.requireActual<object>('expo-crypto'),
  randomUUID: () => (jest.requireActual('crypto') as { randomUUID: () => string }).randomUUID(),
}));

// Notifications (MU-065): a controllable stand-in; see tests/notificationsMock.ts.
jest.mock('expo-notifications', () => jest.requireActual('./notificationsMock').notificationsModule);

beforeEach(() => {
  (jest.requireActual('./notificationsMock') as typeof import('./notificationsMock')).resetNotifications();
});

// The phone's language (MU-067): English unless a test says otherwise. Each test starts in
// English, whatever the previous test chose.
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'en', languageTag: 'en-GB', textDirection: 'ltr' }]),
}));

beforeEach(() => {
  (jest.requireActual('@/i18n') as typeof import('@/i18n')).setLanguage('en');
});
