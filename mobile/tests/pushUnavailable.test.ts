/** MU-070 fix: an app build without the notification native modules still starts. */
it('offers no push instead of stopping the app at start-up', () => {
  jest.isolateModules(() => {
    // As in such a build: the module stops with an error as soon as it is used.
    const missing = () => {
      throw new Error("Cannot find native module 'ExpoApplication'");
    };
    jest.doMock('expo-notifications', () => new Proxy({}, { get: missing }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { notificationsModule } = require('@/features/push/notifications') as {
      notificationsModule: () => unknown;
    };
    expect(notificationsModule()).toBeNull();
  });
});
