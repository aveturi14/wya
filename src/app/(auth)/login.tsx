import AuthShell, { AuthLink } from '@/components/AuthShell';
import CodeBoxes, { CODE_LENGTH } from '@/components/auth/CodeBoxes';
import { LAST_EMAIL_KEY, useEmailCode } from '@/components/auth/useEmailCode';
import { useStepFade } from '@/components/auth/useStepFade';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTheme } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * Welcome and sign in (#426, #433): the first screen, then one question per page: email, the
 * emailed code, or a password for those who set one. A laptop skips the first screen, as the
 * email box sits beside the words. New people use the same button: send-code makes the account.
 * A session appearing is the signal; the root layout then navigates (to returnTo when there is one).
 */
export default function LoginScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { isWide } = useLayout();
  usePageTitle('Sign in');
  const c = useEmailCode({
    minLength: CODE_LENGTH,
    maxLength: CODE_LENGTH,
    shortMessage: `Enter the ${CODE_LENGTH}-digit code from the email`,
    needName: false,
    onWrongCode: () => { haptics.warning(); c.setCodeState(''); },
  });
  const [page, setPage] = useState<'welcome' | 'email' | 'password'>('welcome');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const { setEmail } = c;

  useEffect(() => {
    AsyncStorage.getItem(LAST_EMAIL_KEY).then((last) => {
      // Only fill an empty box: never overwrite what someone has started typing
      if (last) setEmail((typed) => typed || last);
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

  const go = (to: typeof page) => { setPage(to); setPassword(''); c.setError(''); };
  // The password page shows the address from this one and has no box for it
  const openPassword = () => (c.email.includes('@') ? go('password') : c.setError('Enter your email'));
  // Everything on the page follows the step on screen, so it changes together mid-fade
  const fade = useStepFade(c.step === 'code' ? 'code' : page === 'welcome' && isWide ? 'email' : page);
  const step = fade.shown;
  const frame = { step, fade: fade.style, error: c.error };

  if (step === 'welcome') {
    return (
      <AuthShell
        {...frame}
        // Only when there's somewhere to go back to, such as an invite or a link
        back={router.canGoBack()}
        welcome={
          <View style={{ gap: 22 }}>
            <Text style={[theme.type.bodySecondary, { fontSize: 16, lineHeight: 23 }]}>Invites, chat and shared costs for plans with friends.</Text>
            <Button title="Continue with email" size="xl" onPress={() => go('email')} />
          </View>
        }
      />
    );
  }

  if (step === 'code') {
    return (
      <AuthShell
        {...frame}
        heading="Enter your code"
        subheading={`Sent to ${c.email}`}
        onBack={c.backToDetails}
        links={
          <>
            {/* The digits stay after a dropped connection, and there is no button to send them again */}
            {!!c.error && !c.loading && c.code.length === CODE_LENGTH && <AuthLink title="Try again" onPress={() => c.verify()} />}
            {c.loading ? <ActivityIndicator size="small" color={theme.colors.textSecondary} accessibilityLabel="Checking" />
              : c.wait > 0 ? <Text style={[theme.type.value, { color: theme.colors.textSecondary }]}>Send a new code in {c.wait}s</Text>
                : <AuthLink title="Send a new code" onPress={c.send} />}
          </>
        }
      >
        <CodeBoxes value={c.code} onChange={c.setCode} onFull={c.verify} onSubmit={() => c.verify()} disabled={c.loading} />
      </AuthShell>
    );
  }

  if (step === 'password') {
    return (
      <AuthShell
        {...frame}
        heading="Enter your password"
        subheading={`For ${c.email.trim()}`}
        onBack={() => go('email')}
        links={
          <>
            <AuthLink title="Forgot password?" onPress={() => router.push({ pathname: '/(auth)/forgot', params: { email: c.email.trim() } })} />
            <AuthLink title="Email me a code instead" onPress={() => go('email')} />
          </>
        }
        action={<Button title="Sign in" size="xl" onPress={passwordSignIn} loading={signingIn} />}
      >
        <TextField big accessibilityLabel="Enter your password" value={password} onChangeText={setPassword} placeholder="Your password" secure autoFocus autoComplete="current-password" textContentType="password" onSubmitEditing={passwordSignIn} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      {...frame}
      heading="What's your email?"
      subheading="We'll send you a code. Same step if you're new."
      // On a laptop this is the first page, so there's a way back only from a link
      back={!isWide || router.canGoBack()}
      onBack={isWide ? undefined : () => go('welcome')}
      links={<AuthLink title="Use a password instead" onPress={openPassword} />}
      action={<Button title="Send code" size="xl" onPress={c.send} loading={c.loading} />}
    >
      <TextField big accessibilityLabel="What's your email?" value={c.email} onChangeText={c.setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" autoFocus onSubmitEditing={c.send} />
    </AuthShell>
  );
}
