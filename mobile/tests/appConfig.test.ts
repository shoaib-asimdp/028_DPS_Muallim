/** MU-048: build variants in app.config.ts. */
import type { ExpoConfig } from 'expo/config';

import { AppConfigError, BASE_ID, appVariant, variantConfig } from '../app.config';
import { parseConfig } from '../src/config/env';
import appJson from '../app.json';

const base = appJson.expo as unknown as ExpoConfig;
const GOOD = 'https://api.example.org/api/v1';

function build(env: Record<string, string | undefined>) {
  return variantConfig(base, env);
}

describe('app variants', () => {
  it('gives each variant its own name and store ID', () => {
    const dev = build({});
    expect([dev.name, dev.ios?.bundleIdentifier, dev.android?.package]).toEqual([
      'Muallim (Dev)',
      `${BASE_ID}.dev`,
      `${BASE_ID}.dev`,
    ]);
    const preview = build({
      APP_VARIANT: 'preview',
      EXPO_PUBLIC_ENV: 'preview',
      EXPO_PUBLIC_API_URL: GOOD,
    });
    expect([preview.name, preview.android?.package]).toEqual([
      'Muallim (Preview)',
      `${BASE_ID}.preview`,
    ]);
    const production = build({
      APP_VARIANT: 'production',
      EXPO_PUBLIC_ENV: 'production',
      EXPO_PUBLIC_API_URL: GOOD,
    });
    expect([
      production.name,
      production.ios?.bundleIdentifier,
      production.android?.package,
    ]).toEqual(['Muallim', BASE_ID, BASE_ID]);
  });

  it('keeps the shared settings from app.json and declares no special encryption', () => {
    const config = build({});
    expect(config.android?.adaptiveIcon).toEqual(base.android?.adaptiveIcon);
    expect(config.ios?.supportsTablet).toBe(true);
    expect(config.ios?.config?.usesNonExemptEncryption).toBe(false);
    expect(config.plugins).toEqual(base.plugins);
  });

  it('refuses an unknown variant or a mismatched EXPO_PUBLIC_ENV', () => {
    expect(() => appVariant('staging')).toThrow(AppConfigError);
    expect(() =>
      build({ APP_VARIANT: 'production', EXPO_PUBLIC_ENV: 'preview', EXPO_PUBLIC_API_URL: GOOD }),
    ).toThrow('EXPO_PUBLIC_ENV must be "production"');
  });

  it('accepts and refuses the same API addresses as the app does at start-up', () => {
    const urls = [
      undefined,
      '',
      GOOD,
      `${GOOD}/`,
      'http://api.example.org/api/v1',
      'https://api.example.org',
      'https://api.example.org/api/v2',
      'https://api.example.org:8443/api/v1',
      'ftp://api.example.org/api/v1',
      'https://api.example.org/api/v1?x=1',
      'api.example.org/api/v1',
    ];
    for (const variant of ['preview', 'production'] as const) {
      for (const url of urls) {
        const env = { APP_VARIANT: variant, EXPO_PUBLIC_ENV: variant, EXPO_PUBLIC_API_URL: url };
        const buildOk = (() => {
          try {
            build(env);
            return true;
          } catch {
            return false;
          }
        })();
        const appOk = (() => {
          try {
            parseConfig({ EXPO_PUBLIC_ENV: variant, EXPO_PUBLIC_API_URL: url });
            return true;
          } catch {
            return false;
          }
        })();
        expect({ variant, url, buildOk }).toEqual({ variant, url, buildOk: appOk });
      }
    }
  });
});
