/**
 * Network status for tests (MU-064). Starts connected; `setConnected(false)` tells every
 * listener the phone went offline, `setConnected(true)` that it is back.
 */
type State = { isConnected: boolean; isInternetReachable: boolean };
type Listener = (state: State) => void;

const listeners = new Set<Listener>();
let state: State = { isConnected: true, isInternetReachable: true };

export function setConnected(connected: boolean): void {
  state = { isConnected: connected, isInternetReachable: connected };
  listeners.forEach((listener) => listener(state));
}

export function resetNetInfo(): void {
  listeners.clear();
  state = { isConnected: true, isInternetReachable: true };
}

export const netInfoModule = {
  __esModule: true,
  default: {
    addEventListener: (listener: Listener) => {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    fetch: () => Promise.resolve(state),
  },
};
