import AuthShell from '@/components/AuthShell';
import CodeBoxes, { CODE_LENGTH } from '@/components/auth/CodeBoxes';
import { LAST_EMAIL_KEY, useEmailCode } from '@/components/auth/useEmailCode';
import { useStepFade } from '@/components/auth/useStepFade';
import Button from '@/components/ui/Button';
import Logo from '@/components/ui/Logo';
import TextField from '@/components/ui/TextField';
import { Fonts, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

/**
 * Welcome and sign in, one screen (#426): the email code first, a password only for those
 * who set one. New people use the same button: send-code makes the account. A session
 * appearing is the signal; the root layout then navigates (to returnTo when there is one).
 */
export default function LoginScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  usePageTitle('Sign in');
  const c = useEmailCode({
    minLength: CODE_LENGTH,
    maxLength: CODE_LENGTH,
    shortMessage: `Enter the ${CODE_LENGTH}-digit code from the email`,
    needName: false,
    onWrongCode: () => { haptics.warning(); c.setCodeState(''); },
  });
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [remembered, setRemembered] = useState(false);
  // The keyboard waits on arrival (the headline is the welcome); coming back to the email, it doesn't
  const [focusEmail, setFocusEmail] = useState(false);
  const { setEmail } = c;

  useEffect(() => {
    AsyncStorage.getItem(LAST_EMAIL_KEY).then((last) => {
      if (!last) return;
      // Only fill an empty box: never overwrite what someone has started typing
      setEmail((typed) => typed || last);
      setRemembered(true);
    }).catch(() => {});
  }, [setEmail]);

  const passwordSignIn = async () => {
    const email = c.email.trim().toLowerCase();
    if (!email || !password) { c.setError('Enter your email and password'); return; }
    setSigningIn(true); c.setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { c.setError(friendlyError(error)); setSigningIn(false); return; }
    AsyncStorage.setItem(LAST_EMAIL_KEY, email).catch(() => {});
  };

  const switchTo = (password: boolean) => { setUsePassword(password); setPassword(''); c.setError(''); setFocusEmail(true); };
  const changeEmail = () => { c.backToDetails(); setFocusEmail(true); };
  // The heading and fields follow the step on screen, so they change together mid-fade
  const fade = useStepFade(usePassword ? 'password' : c.step);
  const step = fade.shown;

  const hero = (
    <View style={styles.hero}>
      <Logo size={34} />
      <Text style={[theme.type.display, isWide && styles.headlineWide]} accessibilityRole="header">
        Plans that <Text style={[styles.serif, isWide && styles.serifWide]}>actually</Text> happen.
      </Text>
      <Text style={theme.type.bodySecondary}>{"New or back, we'll email you a code. No password needed."}</Text>
    </View>
  );

  return (
    <AuthShell
      // A phone gives the code and password steps the whole page; a laptop keeps the words beside them
      hero={isWide || step === 'details' ? hero : undefined}
      back={step === 'details' && router.canGoBack()}
      heading={step === 'code' ? 'Check your' : step === 'password' ? 'Use your' : undefined}
      accent={step === 'code' ? 'email' : step === 'password' ? 'password' : undefined}
      subheading={step === 'code' ? `We sent a code to ${c.email}. It can take a minute.` : undefined}
      error={c.error}
    >
      {/* M20: the steps crossfade over `fast`; the page stays put and the active box takes focus */}
      <Animated.View style={fade.style}>
        <View key={step} style={styles.step}>
          {step === 'code' ? (
            <>
              <CodeBoxes value={c.code} onChange={c.setCode} onFull={c.verify} onSubmit={() => c.verify()} disabled={c.loading} />
              <Button title="Continue" size="lg" onPress={() => c.verify()} loading={c.loading} />
              <Button title={c.wait > 0 ? `Send a new code in ${c.wait}s` : 'Send a new code'} variant="ghost" disabled={c.wait > 0 || c.loading} onPress={c.send} />
              <Button title="Change email" variant="ghost" onPress={changeEmail} />
            </>
          ) : (
            <>
              <TextField
                label="Email" value={c.email} onChangeText={(v) => { c.setEmail(v); setRemembered(false); }}
                hint={remembered ? 'Last used on this device' : undefined}
                placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress"
                autoFocus={step === 'details' && focusEmail} onSubmitEditing={step === 'details' ? c.send : undefined}
              />
              {step === 'password' ? (
                <>
                  <TextField label="Password" value={password} onChangeText={setPassword} placeholder="Your password" secure autoFocus autoComplete="current-password" textContentType="password" onSubmitEditing={passwordSignIn} />
                  <Button title="Sign in" size="lg" onPress={passwordSignIn} loading={signingIn} />
                  <Button title="Forgot password?" variant="ghost" onPress={() => router.push({ pathname: '/(auth)/forgot', params: c.email ? { email: c.email.trim() } : {} })} />
                  <Button title="Email me a code instead" variant="ghost" onPress={() => switchTo(false)} />
                </>
              ) : (
                <>
                  <Button title="Email me a code" size="lg" onPress={c.send} loading={c.loading} />
                  <Button title="Use a password instead" variant="ghost" onPress={() => switchTo(true)} />
                </>
              )}
            </>
          )}
        </View>
      </Animated.View>
    </AuthShell>
  );
}

const useStyles = makeStyles(() => ({
  hero: { gap: Space.md },
  serif: { fontFamily: Fonts.serif, fontSize: 40 },
  headlineWide: { fontSize: 56, lineHeight: 61 },
  serifWide: { fontSize: 66 },
  step: { gap: Space.md },
}));
