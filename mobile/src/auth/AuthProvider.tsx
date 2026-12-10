import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import NetInfo from '@react-native-community/netinfo';
import { QueryClientProvider } from '@tanstack/react-query';

import {
  createQueryClient,
  getApiClient,
  isApiError,
  type ApiClient,
  type HttpMethod,
} from '@/api';
import { clearOffline } from '@/services/offlineStorage';
import { SessionProvider, type Session } from '@/session';

import { requestLogin } from './authApi';
import { AuthSession, type AuthedRequestOptions } from './authSession';
import { clearTokens, loadTokens, loadUser, saveTokens, saveUser } from './tokenStorage';
import type { AuthUser, StoredTokens, TokenResponse } from './types';

/** Sign-out waits at most this long for the server before clearing the device anyway. */
const LOGOUT_TIMEOUT_MS = 5_000;

type AuthContextValue = {
  user: AuthUser | null;
  /** Signs in and stores both tokens in SecureStore. Throws ApiError or SecureStorageError. */
  signIn: (loginId: string, password: string) => Promise<void>;
  /**
   * Revokes the refresh token on the server (or every session with `everywhere`), then
   * clears SecureStore and returns to sign-in. The device is cleared even when the server
   * cannot be reached.
   */
  signOut: (options?: { everywhere?: boolean }) => Promise<void>;
  /**
   * Replace the password. The server ends every other session and returns a new token
   * pair for this device, which replaces the current one. Throws ApiError (422 with
   * field details for a wrong current password or a refused new one).
   */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  /** Request as the signed-in user, refreshing an expired access token once. */
  request: <T>(method: HttpMethod, path: string, options?: AuthedRequestOptions) => Promise<T>;
  /**
   * Run `task` with the ending session on every sign-out, next to the server sign-out (for
   * example removing this phone's push token, MU-065). Returns a function that removes it.
   */
  onSignOut: (task: SignOutTask) => () => void;
};

export type SignOutTask = (
  request: <T>(method: HttpMethod, path: string, options?: AuthedRequestOptions) => Promise<T>,
) => Promise<void>;

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthState =
  { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: AuthUser };

/**
 * Owns the sign-in state. On start it restores the session from SecureStore by calling
 * GET /auth/me (refreshing an expired access token once); a session the server rejects is
 * cleared. It also owns the server-data cache (TanStack Query): signing out, or the
 * session ending, empties it so the next user never sees the previous user's data.
 */
export function AuthProvider({
  children,
  client: clientOverride,
}: {
  children: ReactNode;
  client?: ApiClient;
}) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const [queryClient] = useState(createQueryClient);
  const [uncheckedSession, setUncheckedSession] = useState<AuthSession | null>(null);
  const signOutTasks = useRef(new Set<SignOutTask>());
  const onSignOut = useCallback((task: SignOutTask) => {
    signOutTasks.current.add(task);
    return () => {
      signOutTasks.current.delete(task);
    };
  }, []);
  const sessionRef = useRef<AuthSession | null>(null);
  const clientRef = useRef<ApiClient | null>(clientOverride ?? null);
  const getClient = useCallback(() => (clientRef.current ??= getApiClient()), []);

  const startSession = useCallback(
    (tokens: StoredTokens) => {
      const session: AuthSession = new AuthSession(getClient(), tokens, {
        saveTokens,
        onUser: (user) => {
          if (sessionRef.current === session) {
            setState({ status: 'signedIn', user });
            void saveUser(user).catch(() => undefined);
          }
        },
        onSessionEnded: () => {
          if (sessionRef.current !== session) {
            return; // an older session; a newer sign-in must not be undone
          }
          sessionRef.current = null;
          setState({ status: 'signedOut' });
          queryClient.clear();
          void clearTokens().catch(() => undefined);
          void clearOffline().catch(() => undefined);
        },
      });
      sessionRef.current = session;
      return session;
    },
    [getClient, queryClient],
  );

  useEffect(() => {
    let cancelled = false;
    async function restore(): Promise<AuthState> {
      let tokens: StoredTokens | null;
      try {
        tokens = await loadTokens();
      } catch {
        return { status: 'signedOut' };
      }
      if (!tokens) {
        return { status: 'signedOut' };
      }
      const session = startSession(tokens);
      try {
        const user = await session.request<AuthUser>('GET', '/auth/me');
        void saveUser(user).catch(() => undefined);
        return { status: 'signedIn', user };
      } catch (error) {
        // No connection (MU-064): open as the last known account; it is checked again once
        // the phone is back online. Rejected sessions were already cleared by the session.
        const offline = isApiError(error) && (error.kind === 'network' || error.kind === 'timeout');
        const known = offline ? await loadUser() : null;
        if (known && sessionRef.current === session) {
          setUncheckedSession(session);
          return { status: 'signedIn', user: known };
        }
        if (sessionRef.current === session) {
          sessionRef.current = null;
        }
        return { status: 'signedOut' };
      }
    }
    void restore().then((next) => {
      if (!cancelled) {
        setState((current) => (current.status === 'loading' ? next : current));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [startSession]);

  // Opened offline as the last known account: ask the server who this is once it is reachable.
  useEffect(() => {
    if (!uncheckedSession) {
      return;
    }
    let checking = false;
    const stop = NetInfo.addEventListener((net) => {
      if (checking || net.isConnected === false || net.isInternetReachable === false) {
        return;
      }
      checking = true;
      uncheckedSession
        .request<AuthUser>('GET', '/auth/me')
        .then((user) => {
          if (sessionRef.current === uncheckedSession) {
            setState({ status: 'signedIn', user });
            void saveUser(user).catch(() => undefined);
          }
          setUncheckedSession(null);
        })
        .catch(() => {
          checking = false; // still offline; a rejected session has signed out already
        });
    });
    return stop;
  }, [uncheckedSession]);

  const signIn = useCallback(
    async (loginId: string, password: string) => {
      const response = await requestLogin(getClient(), loginId, password);
      const tokens = {
        accessToken: response.access_token,
        refreshToken: response.refresh_token,
      };
      await saveTokens(tokens);
      queryClient.clear();
      startSession(tokens);
      setState({ status: 'signedIn', user: response.user });
      void saveUser(response.user).catch(() => undefined);
      // Offline data of any other account never stays next to this one.
      void clearOffline(response.user.id).catch(() => undefined);
    },
    [getClient, queryClient, startSession],
  );

  const signOut = useCallback(
    async ({ everywhere = false }: { everywhere?: boolean } = {}) => {
      const session = sessionRef.current;
      sessionRef.current = null;
      setState({ status: 'signedOut' });
      queryClient.clear();
      // Unsent Today saves and the copies kept for offline use go with the account.
      void clearOffline().catch(() => undefined);
      if (session && !session.isEnded) {
        const path = everywhere ? '/auth/logout?all=true' : '/auth/logout';
        const send = <T,>(method: HttpMethod, taskPath: string, options?: AuthedRequestOptions) =>
          session.request<T>(method, taskPath, { timeoutMs: LOGOUT_TIMEOUT_MS, ...options });
        // Tasks first (they need the session), then the server sign-out; never blocking.
        await Promise.all(
          [...signOutTasks.current].map((task) => task(send).catch(() => undefined)),
        );
        await session
          .request('POST', path, {
            body: { refresh_token: session.refreshToken },
            timeoutMs: LOGOUT_TIMEOUT_MS,
          })
          .catch(() => undefined); // the device is signed out either way
      }
      await clearTokens().catch(() => undefined);
    },
    [queryClient],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const session = sessionRef.current;
      if (!session) {
        throw new Error('Not signed in');
      }
      const response = await session.request<TokenResponse>('POST', '/auth/change-password', {
        body: { current_password: currentPassword, new_password: newPassword },
      });
      const tokens = { accessToken: response.access_token, refreshToken: response.refresh_token };
      // The old pair is already revoked on the server, so switch even if storing fails;
      // the next app start then asks for sign-in.
      startSession(tokens);
      setState({ status: 'signedIn', user: response.user });
      await saveTokens(tokens).catch(() => undefined);
      void saveUser(response.user).catch(() => undefined);
    },
    [startSession],
  );

  const request = useCallback(
    <T,>(method: HttpMethod, path: string, options?: AuthedRequestOptions): Promise<T> => {
      const session = sessionRef.current;
      if (!session) {
        return Promise.reject(new Error('Not signed in'));
      }
      return session.request<T>(method, path, options);
    },
    [],
  );

  const session: Session = useMemo(() => {
    if (state.status === 'signedIn') {
      return {
        status: 'signedIn',
        role: state.user.role,
        mustChangePassword: state.user.must_change_password,
      };
    }
    return { status: state.status };
  }, [state]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: state.status === 'signedIn' ? state.user : null,
      signIn,
      signOut,
      changePassword,
      request,
      onSignOut,
    }),
    [state, signIn, signOut, changePassword, request, onSignOut],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={value}>
        <SessionProvider session={session}>{children}</SessionProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
