import {
  NotoNaskhArabic_400Regular,
  NotoNaskhArabic_700Bold,
  useFonts,
} from '@expo-google-fonts/noto-naskh-arabic';
import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran';
import { SplashScreen, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorState, Screen } from '@/components/ui';
import { navigationTheme } from '@/navigation/navigationTheme';
import { RootNavigator } from '@/navigation/RootNavigator';
import { AuthProvider } from '@/auth';
import { OutboxProvider } from '@/features/offline/OutboxProvider';
import { PushProvider } from '@/features/push/PushProvider';
import { PreferencesProvider, usePreferences } from '@/settings/PreferencesProvider';
import { useSession } from '@/session';

// Keep the splash screen up until the stored session has been checked and the Arabic font
// has loaded (or failed: text then falls back to the system font).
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
  const [fontsLoaded, fontError] = useFonts({
    NotoNaskhArabic_400Regular,
    NotoNaskhArabic_700Bold,
    AmiriQuran_400Regular, // the Quran reader (MU-068)
  });
  const ready = session.status !== 'loading' && (fontsLoaded || fontError !== null);
  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);
  return <RootNavigator />;
}

/**
 * Light status bar text over the brand header once signed in (MU-072); on the sign-in
 * screens, which have no header, it follows the theme.
 */
function AppStatusBar() {
  const { scheme } = usePreferences();
  const session = useSession();
  const onHeader = session.status === 'signedIn' && !session.mustChangePassword;
  return <StatusBar style={onHeader || scheme === 'dark' ? 'light' : 'dark'} />;
}

/** Navigation colours and the status bar follow the theme; a new language redraws the screens. */
function ThemedApp() {
  const { scheme, language } = usePreferences();
  return (
    <ThemeProvider value={navigationTheme(scheme)}>
      <AuthProvider>
        <OutboxProvider>
          <PushProvider>
            <AppStatusBar />
            <SplashGate key={language} />
          </PushProvider>
        </OutboxProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PreferencesProvider>
        <ThemedApp />
      </PreferencesProvider>
    </SafeAreaProvider>
  );
}
