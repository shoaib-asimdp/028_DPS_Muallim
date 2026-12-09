import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getApiClient, isApiError, type ApiClient } from '@/api';
import { SessionProvider, type Session } from '@/session';

import { fetchCurrentUser, requestLogin } from './authApi';
import { clearTokens, loadTokens, saveTokens } from './tokenStorage';
import type { AuthUser } from './types';

type AuthContextValue = {
  user: AuthUser | null;
  /** Signs in and stores both tokens in SecureStore. Throws ApiError or SecureStorageError. */
  signIn: (loginId: string, password: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: AuthUser };

/**
 * Owns the sign-in state. On start it restores the session from SecureStore by calling
 * GET /auth/me; a rejected token (401) is removed. Refreshing an expired access token and
 * signing out arrive with MU-006, so until then an expired token means signing in again.
 */
export function AuthProvider({
  children,
  client: clientOverride,
}: {
  children: ReactNode;
  client?: ApiClient;
}) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const client = clientOverride ?? null;

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      try {
        const tokens = await loadTokens();
        if (!tokens) {
          return { status: 'signedOut' } as const;
        }
        const user = await fetchCurrentUser(client ?? getApiClient(), tokens.accessToken);
        return { status: 'signedIn', user } as const;
      } catch (error) {
        if (isApiError(error) && error.status === 401) {
          await clearTokens().catch(() => undefined);
        }
        return { status: 'signedOut' } as const;
      }
    }
    void restore().then((next) => {
      if (!cancelled) {
        setState(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [client]);

  const signIn = useCallback(
    async (loginId: string, password: string) => {
      const response = await requestLogin(client ?? getApiClient(), loginId, password);
      await saveTokens({
        accessToken: response.access_token,
        refreshToken: response.refresh_token,
      });
      setState({ status: 'signedIn', user: response.user });
    },
    [client],
  );

  const session: Session = useMemo(() => {
    if (state.status === 'signedIn') {
      return { status: 'signedIn', role: state.user.role };
    }
    return { status: state.status };
  }, [state]);

  const value = useMemo<AuthContextValue>(
    () => ({ user: state.status === 'signedIn' ? state.user : null, signIn }),
    [state, signIn],
  );

  return (
    <AuthContext.Provider value={value}>
      <SessionProvider session={session}>{children}</SessionProvider>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
