import { isApiError, type ApiClient, type HttpMethod, type RequestOptions } from '@/api';

import type { AuthUser, StoredTokens, TokenResponse } from './types';

export type AuthSessionHandlers = {
  /** Persist a rotated token pair (SecureStore). Called before the new pair is used. */
  saveTokens: (tokens: StoredTokens) => Promise<void>;
  /** The server rejected the session: clear stored tokens and show sign-in. */
  onSessionEnded: () => void;
  /** The refresh response carries the user again; keeps role and profile current. */
  onUser?: (user: AuthUser) => void;
};

export type AuthedRequestOptions = Omit<RequestOptions, 'accessToken'>;

/**
 * Makes requests as the signed-in user (ARCHITECTURE §8, TESTING-STRATEGY N6).
 *
 * - Adds the access token to every request.
 * - On `401 TOKEN_EXPIRED` it refreshes once and retries the request once. Requests that
 *   expire at the same time share one refresh: the server treats a second use of the same
 *   refresh token as theft and signs the user out everywhere.
 * - Any other 401, or a failed refresh, ends the session. Network errors do not: the
 *   tokens are kept and the caller sees the error.
 */
export class AuthSession {
  private tokens: StoredTokens;
  private refreshing: Promise<void> | null = null;
  private ended = false;

  constructor(
    private readonly client: ApiClient,
    tokens: StoredTokens,
    private readonly handlers: AuthSessionHandlers,
  ) {
    this.tokens = tokens;
  }

  get refreshToken(): string {
    return this.tokens.refreshToken;
  }

  get isEnded(): boolean {
    return this.ended;
  }

  async request<T>(
    method: HttpMethod,
    path: string,
    options: AuthedRequestOptions = {},
  ): Promise<T> {
    const usedToken = this.tokens.accessToken;
    try {
      return await this.client.request<T>(method, path, {
        ...options,
        accessToken: usedToken,
      });
    } catch (error) {
      if (!isApiError(error) || error.status !== 401) {
        throw error;
      }
      if (error.code !== 'TOKEN_EXPIRED') {
        this.end();
        throw error;
      }
    }
    // Another request may already have refreshed while this one was in flight.
    if (this.tokens.accessToken === usedToken) {
      await this.refresh();
    }
    try {
      return await this.client.request<T>(method, path, {
        ...options,
        accessToken: this.tokens.accessToken,
      });
    } catch (error) {
      if (isApiError(error) && error.status === 401) {
        this.end();
      }
      throw error;
    }
  }

  /** Exchange the refresh token for a new pair; concurrent callers share one call. */
  refresh(): Promise<void> {
    this.refreshing ??= this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  /** Mark the session over (e.g. after sign-out); later 401s do not report again. */
  end(): void {
    if (!this.ended) {
      this.ended = true;
      this.handlers.onSessionEnded();
    }
  }

  private async doRefresh(): Promise<void> {
    let response: TokenResponse;
    try {
      response = await this.client.post<TokenResponse>('/auth/refresh', {
        refresh_token: this.tokens.refreshToken,
      });
    } catch (error) {
      if (isApiError(error) && error.status === 401) {
        this.end();
      }
      throw error;
    }
    const next = {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
    };
    // The old refresh token is now revoked on the server, so the new pair must be kept
    // even if storing it fails; in that case the next app start asks for sign-in.
    this.tokens = next;
    this.handlers.onUser?.(response.user);
    await this.handlers.saveTokens(next).catch(() => undefined);
  }
}
