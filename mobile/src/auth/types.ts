import type { Role } from '@/session';

/** The signed-in user, as returned by POST /auth/login and GET /auth/me. */
export type AuthUser = {
  id: string;
  role: Role;
  login_id: string;
  full_name: string;
  must_change_password: boolean;
};

export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: AuthUser;
};

export type StoredTokens = {
  accessToken: string;
  refreshToken: string;
};
