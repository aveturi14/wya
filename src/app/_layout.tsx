import AskName from '@/components/auth/AskName';
import BlockedScreen from '@/components/auth/BlockedScreen';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import DialogHost from '@/components/ui/DialogHost';
import { ThemeProvider, useTheme } from '@/hooks/useTheme';
import { UnreadProvider } from '@/hooks/useUnread';
import { startCrashReports } from '@/lib/startCrashReports';
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, useFonts } from '@expo-google-fonts/geist';
import { GeistMono_400Regular, GeistMono_500Medium } from '@expo-google-fonts/geist-mono';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import { Stack, useGlobalSearchParams, usePathname, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

// Phones: keep the splash up until the fonts are in (see RootLayout)
SplashScreen.preventAutoHideAsync().catch(() => {});

function RootLayoutNav() {
  const { theme } = useTheme();
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const params = useGlobalSearchParams<{ returnTo?: string }>();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === '(auth)';
    // Invite links and collection links (/c/<code>) open signed out
    const inInviteGroup = segments[0] === 'invite' || (segments[0] as string) === 'c';
    // The password reset page signs you in itself, from its link
    const inReset = (segments[0] as string) === 'reset-password';
    // An unknown address says so (app/+not-found.tsx), signed in or out
    const notFound = segments[0] === '+not-found';
    // Money is a tab, but emails link to it (#527), so it comes back too
    if (!session && (pathname === '/money' || ['pay', 'collect', 'event', 'receipt', 'dues', 'activity', 'events'].includes(segments[0] as string))) {
      // A link to a page (pay, event, bill…) comes back to it after signing in
      router.replace({ pathname: '/(auth)/login', params: { returnTo: pathname } });
    } else if (!session && !inAuthGroup && !inInviteGroup && !inReset && !notFound) {
      router.replace('/(auth)/welcome');
    } else if (session && inAuthGroup) {
      const returnTo = Array.isArray(params.returnTo) ? params.returnTo[0] : params.returnTo;
      // Only a path inside wya: the router opens https://… addresses as outside links, so a crafted link could send people away after sign-in
      const inApp = typeof returnTo === 'string' && /^\/(?![/\\])/.test(returnTo);
      router.replace((inApp ? returnTo : '/(tabs)/home') as any);
    }
  }, [session, loading, segments]);

  // A stack (not a bare Slot) so pages opened from the tabs, like Activity and
  // events, slide in on phones and can be swiped back
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }} />;
}

function ThemedRoot() {
  const { theme } = useTheme();

  // Keeps the area behind the app (and the web page) in the theme's background
  useEffect(() => { SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {}); }, [theme]);
  // The web page behind the app (seen when it bounces past an edge) follows the in-app light/dark choice
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.body.style.backgroundColor = theme.colors.background;
  }, [theme]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AuthProvider>
        <UnreadProvider>
          <RootLayoutNav />
          <AskName />
          <BlockedScreen />
          <DialogHost />
        </UnreadProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

function RootLayout() {
  // On phones, text drawn before its font has loaded keeps the system font for good,
  // so hold the splash until the (bundled, near-instant) fonts are ready. The web waits
  // too (otherwise it flashes Times New Roman first), but never more than 3 seconds.
  // A failed or slow load falls back to system fonts.
  const [webGaveUp, setWebGaveUp] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const t = setTimeout(() => setWebGaveUp(true), 3000);
    return () => clearTimeout(t);
  }, []);
  const [loaded, error] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_400Regular,
    GeistMono_500Medium,
    InstrumentSerif_400Regular_Italic,
    // Not in Expo's Archivo package (normal width only), so it's bundled; names match Fonts in constants/theme.ts
    ArchivoExpanded_900Black: require('../../assets/fonts/ArchivoExpanded-Black.ttf'),
  });
  const ready = loaded || !!error || webGaveUp;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  if (!ready) return null;

  return (
    <ThemeProvider>
      <ThemedRoot />
    </ThemeProvider>
  );
}

// Outside React, so a crash on the very first draw is reported too
export default startCrashReports(RootLayout);
