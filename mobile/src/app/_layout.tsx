import { SplashScreen, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorState, Screen } from '@/components/ui';
import { navigationTheme } from '@/navigation/navigationTheme';
import { RootNavigator } from '@/navigation/RootNavigator';
import { SessionProvider, useSession } from '@/session';

// Keep the splash screen up until the session is known (sign-in restore arrives with MU-005).
void SplashScreen.preventAutoHideAsync();

/** Catches render errors anywhere below the root layout; shows no technical details. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <Screen centered scroll={false} edges={['top', 'bottom', 'left', 'right']}>
        <ErrorState onRetry={() => void retry()} />
      </Screen>
    </SafeAreaProvider>
  );
}

function SplashGate() {
  const session = useSession();
  const ready = session.status !== 'loading';
  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);
  return <RootNavigator />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider value={navigationTheme}>
        <SessionProvider>
          <StatusBar style="dark" />
          <SplashGate />
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
