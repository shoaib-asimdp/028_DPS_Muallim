/**
 * Public build-time configuration. EXPO_PUBLIC_* values are embedded in the app bundle,
 * so they must never hold secrets. Expo only inlines static `process.env.EXPO_PUBLIC_X`
 * reads (no destructuring, no computed keys), which is why readPublicEnv() spells each one out.
 */

export const APP_ENVS = ['development', 'preview', 'production'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

/** Backend API version prefix; must match the FastAPI router prefix. */
export const API_PREFIX = '/api/v1';

/**
 * Used only in development when EXPO_PUBLIC_API_URL is unset. It reaches the API on this
 * computer (web, iOS simulator); a phone or Android emulator needs EXPO_PUBLIC_API_URL.
 */
export const DEV_DEFAULT_API_URL = `http://localhost:8010${API_PREFIX}`;

export type PublicEnv = {
  EXPO_PUBLIC_API_URL?: string;
  EXPO_PUBLIC_ENV?: string;
};

export type AppConfig = {
  env: AppEnv;
  /** Absolute API base URL ending in /api/v1, without a trailing slash. */
  apiUrl: string;
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const URL_PATTERN = /^(https?):\/\/[^\s/?#]+(\/[^\s?#]*)?$/i;

/** Validate and normalise public configuration. Pure, so it is easy to test. */
export function parseConfig(publicEnv: PublicEnv): AppConfig {
  const rawEnv = publicEnv.EXPO_PUBLIC_ENV?.trim() || 'development';
  if (!(APP_ENVS as readonly string[]).includes(rawEnv)) {
    throw new ConfigError(`EXPO_PUBLIC_ENV must be one of: ${APP_ENVS.join(', ')}.`);
  }
  const env = rawEnv as AppEnv;

  const rawUrl = publicEnv.EXPO_PUBLIC_API_URL?.trim();
  if (!rawUrl) {
    if (env === 'development') {
      return { env, apiUrl: DEV_DEFAULT_API_URL };
    }
    throw new ConfigError(`EXPO_PUBLIC_API_URL is required when EXPO_PUBLIC_ENV is "${env}".`);
  }

  const apiUrl = rawUrl.replace(/\/+$/, '');
  const match = URL_PATTERN.exec(apiUrl);
  if (!match) {
    throw new ConfigError('EXPO_PUBLIC_API_URL must be an absolute http(s) URL.');
  }
  if (env !== 'development' && match[1].toLowerCase() !== 'https') {
    throw new ConfigError('EXPO_PUBLIC_API_URL must use https outside development.');
  }
  if (!apiUrl.endsWith(API_PREFIX)) {
    throw new ConfigError(`EXPO_PUBLIC_API_URL must end with ${API_PREFIX}.`);
  }
  return { env, apiUrl };
}

/**
 * The privacy policy page (MU-063), served by the same server as the API: the API address
 * without its /api/v1 prefix, plus /privacy. Store listings link to the same page.
 */
export function privacyPolicyUrl(apiUrl: string): string {
  return `${apiUrl.slice(0, apiUrl.length - API_PREFIX.length)}/privacy`;
}

/** Read the EXPO_PUBLIC_* variables (static references so Expo can inline them). */
export function readPublicEnv(): PublicEnv {
  return {
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_ENV: process.env.EXPO_PUBLIC_ENV,
  };
}

let cached: AppConfig | undefined;

/** The validated app configuration; throws ConfigError on invalid values. */
export function getConfig(): AppConfig {
  cached ??= parseConfig(readPublicEnv());
  return cached;
}
