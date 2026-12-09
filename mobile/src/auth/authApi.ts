import type { ApiClient } from '@/api';

import type { AuthUser, TokenResponse } from './types';

/** POST /auth/login. Throws ApiError (401 INVALID_CREDENTIALS, 422, network, ...). */
export function requestLogin(
  client: ApiClient,
  loginId: string,
  password: string,
): Promise<TokenResponse> {
  return client.post<TokenResponse>('/auth/login', { login_id: loginId, password });
}

/** GET /auth/me with the stored access token. */
export function fetchCurrentUser(client: ApiClient, accessToken: string): Promise<AuthUser> {
  return client.get<AuthUser>('/auth/me', { accessToken });
}
