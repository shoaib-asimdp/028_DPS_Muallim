import { createContext, useContext, type ReactNode } from 'react';

import { SIGNED_OUT, type Session } from './types';

const SessionContext = createContext<Session>(SIGNED_OUT);

type SessionProviderProps = {
  /** Defaults to signed out. Authentication stories will supply the real session. */
  session?: Session;
  children: ReactNode;
};

export function SessionProvider({ session = SIGNED_OUT, children }: SessionProviderProps) {
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/** The current session. Screens use it for display only; the API enforces permissions. */
export function useSession(): Session {
  return useContext(SessionContext);
}
