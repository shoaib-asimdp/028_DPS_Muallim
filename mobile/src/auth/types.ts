import type { Role } from '@/session';

/** A parent's linked child, as listed in /auth/me (MU-018). */
export type ChildSummary = {
  id: string;
  full_name: string;
  status: 'active' | 'paused' | 'left';
};

/** The signed-in user, as returned by POST /auth/login and GET /auth/me. */
export type AuthUser = {
  id: string;
  role: Role;
  login_id: string;
  full_name: string;
  must_change_password: boolean;
  /** Parents only: linked children, sorted by name. */
  children?: ChildSummary[] | null;
  /** Students only: their own student record. */
  student_id?: string | null;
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
