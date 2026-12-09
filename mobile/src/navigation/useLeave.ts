import { useRouter, type Href } from 'expo-router';

/** Go back, or to `fallback` when there is nothing to go back to (e.g. a deep link). */
export function useLeave(fallback: Href): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback));
}
