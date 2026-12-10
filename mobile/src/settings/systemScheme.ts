import { useColorScheme } from 'react-native';

/** The phone's light or dark setting (its own module so tests can set it). */
export function useSystemColorScheme(): 'light' | 'dark' {
  return useColorScheme() === 'dark' ? 'dark' : 'light';
}
