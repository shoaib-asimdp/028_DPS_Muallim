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
