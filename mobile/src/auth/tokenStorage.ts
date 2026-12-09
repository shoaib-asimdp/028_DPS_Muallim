import { deleteSecureItem, getSecureItem, saveSecureItem } from '@/services/secureStorage';

import type { StoredTokens } from './types';

/** SecureStore keys. Tokens are never written anywhere else (never AsyncStorage or logs). */
export const ACCESS_TOKEN_KEY = 'muallim.access_token';
export const REFRESH_TOKEN_KEY = 'muallim.refresh_token';

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  await saveSecureItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  await saveSecureItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

/** Both tokens, or null when either is missing. */
export async function loadTokens(): Promise<StoredTokens | null> {
  const accessToken = await getSecureItem(ACCESS_TOKEN_KEY);
  const refreshToken = await getSecureItem(REFRESH_TOKEN_KEY);
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}

export async function clearTokens(): Promise<void> {
  await deleteSecureItem(ACCESS_TOKEN_KEY);
  await deleteSecureItem(REFRESH_TOKEN_KEY);
}
