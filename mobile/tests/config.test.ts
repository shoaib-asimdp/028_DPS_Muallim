import {
  API_PREFIX,
  ConfigError,
  DEV_DEFAULT_API_URL,
  parseConfig,
  readPublicEnv,
} from '@/config';

describe('parseConfig', () => {
  it('uses the configured development API URL', () => {
    expect(
      parseConfig({
        EXPO_PUBLIC_ENV: 'development',
        EXPO_PUBLIC_API_URL: 'http://192.0.2.10:8010/api/v1',
      }),
    ).toEqual({ env: 'development', apiUrl: 'http://192.0.2.10:8010/api/v1' });
  });

  it('defaults to development and the local API when nothing is set', () => {
    expect(parseConfig({})).toEqual({ env: 'development', apiUrl: DEV_DEFAULT_API_URL });
    expect(DEV_DEFAULT_API_URL).toBe('http://localhost:8010/api/v1');
  });

  it('accepts an https production URL and strips trailing slashes and whitespace', () => {
    expect(
      parseConfig({
        EXPO_PUBLIC_ENV: 'production',
        EXPO_PUBLIC_API_URL: ' https://api.example.org/api/v1/ ',
      }),
    ).toEqual({ env: 'production', apiUrl: 'https://api.example.org/api/v1' });
  });

  it.each(['preview', 'production'])('requires an API URL in %s', (env) => {
    expect(() => parseConfig({ EXPO_PUBLIC_ENV: env })).toThrow(ConfigError);
  });

  it.each(['preview', 'production'])('refuses plain http in %s', (env) => {
    expect(() =>
      parseConfig({ EXPO_PUBLIC_ENV: env, EXPO_PUBLIC_API_URL: 'http://api.example.org/api/v1' }),
    ).toThrow('https');
  });

  it.each([
    ['not a url', 'absolute http(s) URL'],
    ['ftp://example.org/api/v1', 'absolute http(s) URL'],
    ['http://localhost:8010', API_PREFIX],
    ['http://localhost:8010/api/v2', API_PREFIX],
  ])('rejects %s', (url, message) => {
    expect(() => parseConfig({ EXPO_PUBLIC_API_URL: url })).toThrow(message);
  });

  it('rejects an unknown environment name', () => {
    expect(() => parseConfig({ EXPO_PUBLIC_ENV: 'staging' })).toThrow('EXPO_PUBLIC_ENV');
  });
});

describe('reading EXPO_PUBLIC_* variables', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('reads the API URL and environment from process.env', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.org/api/v1';
    process.env.EXPO_PUBLIC_ENV = 'production';

    expect(readPublicEnv()).toEqual({
      EXPO_PUBLIC_API_URL: 'https://api.example.org/api/v1',
      EXPO_PUBLIC_ENV: 'production',
    });
  });

  it('getConfig validates the environment once and caches the result', () => {
    jest.isolateModules(() => {
      process.env.EXPO_PUBLIC_API_URL = 'https://api.example.org/api/v1';
      process.env.EXPO_PUBLIC_ENV = 'preview';
      const { getConfig: freshGetConfig } = jest.requireActual<typeof import('@/config')>(
        '@/config',
      );
      const first = freshGetConfig();
      process.env.EXPO_PUBLIC_API_URL = 'https://changed.example.org/api/v1';

      expect(first).toEqual({ env: 'preview', apiUrl: 'https://api.example.org/api/v1' });
      expect(freshGetConfig()).toBe(first);
    });
  });
});
