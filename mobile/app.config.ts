/**
 * App variants for EAS builds (MU-048). `app.json` holds the shared settings; this file
 * gives each build profile its own name and bundle ID, so the development and preview apps
 * can sit next to the store app on one phone, and refuses to build a preview or production
 * app whose API address is missing or not HTTPS.
 *
 * APP_VARIANT and EXPO_PUBLIC_ENV come from eas.json; EXPO_PUBLIC_API_URL comes from the EAS
 * environment variables of the profile's environment (see docs/development/MOBILE-BUILDS.md).
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

// Expo loads this file on its own, so it cannot import the app's TypeScript modules. The API
// address rules below repeat src/config/env.ts; tests/appConfig.test.ts keeps them in step.
const APP_ENVS = ['development', 'preview', 'production'] as const;
type AppEnv = (typeof APP_ENVS)[number];
const API_PREFIX = '/api/v1';
const HTTPS_URL = /^https:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i;

export class AppConfigError extends Error {}

/** Store identity. It cannot change once the app is published in either store. */
export const BASE_ID = 'org.muallim.app';
export const BASE_NAME = 'Muallim';

const SUFFIX: Record<AppEnv, { id: string; name: string }> = {
  development: { id: '.dev', name: ' (Dev)' },
  preview: { id: '.preview', name: ' (Preview)' },
  production: { id: '', name: '' },
};

export function appVariant(raw: string | undefined): AppEnv {
  const variant = raw?.trim() || 'development';
  if (!(APP_ENVS as readonly string[]).includes(variant)) {
    throw new AppConfigError(`APP_VARIANT must be one of: ${APP_ENVS.join(', ')}.`);
  }
  return variant as AppEnv;
}

export function variantConfig(
  config: ExpoConfig,
  env: Record<string, string | undefined>,
): ExpoConfig {
  const variant = appVariant(env.APP_VARIANT);
  if (variant !== 'development') {
    if (env.EXPO_PUBLIC_ENV !== variant) {
      throw new AppConfigError(`EXPO_PUBLIC_ENV must be "${variant}" for the ${variant} build.`);
    }
    // Same rules the app applies at start-up: present, https, ending in /api/v1.
    const url = env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '') ?? '';
    if (!HTTPS_URL.test(url) || !url.endsWith(API_PREFIX)) {
      throw new AppConfigError(
        `EXPO_PUBLIC_API_URL must be set to an https address ending in ${API_PREFIX} ` +
          `for the ${variant} build (EAS environment "${variant}").`,
      );
    }
  }
  const id = BASE_ID + SUFFIX[variant].id;
  return {
    ...config,
    name: BASE_NAME + SUFFIX[variant].name,
    ios: {
      ...config.ios,
      bundleIdentifier: id,
      // Only standard HTTPS: no export-compliance documents needed.
      config: { ...config.ios?.config, usesNonExemptEncryption: false },
    },
    android: { ...config.android, package: id },
  };
}

export default ({ config }: ConfigContext): ExpoConfig =>
  variantConfig(config as ExpoConfig, process.env);
