import AuthShell from '@/components/AuthShell';
import { LAST_EMAIL_KEY, useEmailCode } from '@/components/auth/useEmailCode';
import { useStepFade } from '@/components/auth/useStepFade';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { Space } from '@/constants/theme';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles } from '@/hooks/useTheme';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

/**
 * Sign in (S1, J11): the email code first, a password only for those who set one.
 * New people use the same button: send-code makes the account. A session appearing
 * is the signal; the root layout then navigates (to returnTo when there is one).
 */
export default function LoginScreen() {
  const router = useRouter();
  const styles = useStyles();
  usePageTitle('Sign in');
  const c = useEmailCode({ minLength: 6, maxLength: 10, shortMessage: 'Enter the code from the email', needName: false });
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [remembered, setRemembered] = useState(false);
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

  const switchTo = (password: boolean) => { setUsePassword(password); setPassword(''); c.setError(''); };
  // The heading, fields and footer all follow the step on screen, so they change together mid-fade
  const fade = useStepFade(usePassword ? 'password' : c.step);
  const step = fade.shown;

  return (
    <AuthShell
      heading="Welcome"
      accent="back"
      subheading={step === 'code' ? `We sent a code to ${c.email}. It can take a minute.`
        : step === 'password' ? 'Sign in with the password you set.'
        : "We'll email you a code. No password needed."}
      error={c.error}
      glow="sunset"
      footer={step === 'details' ? (
        <View style={styles.footer}>
          <Button title="Set a password? Use it instead" variant="ghost" onPress={() => switchTo(true)} />
          <Text style={styles.newHere}>{"New here? Same button: we'll make your account."}</Text>
        </View>
      ) : step === 'password' ? (
        <Button title="Email me a code instead" variant="ghost" onPress={() => switchTo(false)} />
      ) : undefined}
    >
      {/* M20: the steps crossfade over `fast`; the page stays put and the active box takes focus */}
      <Animated.View style={fade.style}>
        <View key={step} style={styles.step}>
          {step === 'code' ? (
            <>
              <TextField label="Code" value={c.code} onChangeText={c.setCode} placeholder="12345678" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus onSubmitEditing={() => c.verify()} />
              <Button title="Continue" size="lg" onPress={() => c.verify()} loading={c.loading} />
              <Button title={c.wait > 0 ? `Send a new code in ${c.wait}s` : 'Send a new code'} variant="ghost" disabled={c.wait > 0 || c.loading} onPress={c.send} />
              <Button title="Change email" variant="ghost" onPress={c.backToDetails} />
            </>
          ) : (
            <>
              <TextField
                label="Email" value={c.email} onChangeText={(v) => { c.setEmail(v); setRemembered(false); }}
                hint={remembered ? 'Last used on this device' : undefined}
                placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress"
                autoFocus={step === 'details'} onSubmitEditing={step === 'details' ? c.send : undefined}
              />
              {step === 'password' ? (
                <>
                  <TextField label="Password" value={password} onChangeText={setPassword} placeholder="Your password" secure autoFocus autoComplete="current-password" textContentType="password" onSubmitEditing={passwordSignIn} />
                  <View style={styles.forgot}>
                    <Button title="Forgot password?" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(auth)/forgot', params: c.email ? { email: c.email.trim() } : {} })} />
                  </View>
                  <Button title="Sign in" size="lg" onPress={passwordSignIn} loading={signingIn} />
                </>
              ) : (
                <Button title="Email me a code" size="lg" onPress={c.send} loading={c.loading} />
              )}
            </>
          )}
        </View>
      </Animated.View>
    </AuthShell>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: Space.xs, alignItems: 'center' },
  newHere: { ...t.type.caption, textAlign: 'center' },
  step: { gap: Space.md },
  // Pulls "Forgot password?" up under its field, as before the redesign
  forgot: { alignSelf: 'flex-end', marginTop: -Space.xs },
}));
