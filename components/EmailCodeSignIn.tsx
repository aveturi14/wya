import { useEmailCode } from '@/components/auth/useEmailCode';
import { useStepFade } from '@/components/auth/useStepFade';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

/**
 * Passwordless sign-in for guests (#96): name + email, then the code we send (Supabase sends 8 digits; the box takes 6 to 10).
 * The logic is `useEmailCode`, shared with the invite's "Save your answer" sheet. It's a normal account
 * (new, or the existing one for that email), so every access rule still applies. A session appearing is
 * the signal for the caller; nothing is returned. The collection link (app/c/[code].tsx) uses this one.
 */
export default function EmailCodeSignIn({ cta = 'Email me a code' }: { cta?: string }) {
  const { theme } = useTheme();
  const c = useEmailCode({ minLength: 6, maxLength: 10, shortMessage: 'Enter the code from the email' });

  const fade = useStepFade(c.step);

  return (
    <View style={{ gap: Space.md }}>
      {/* M20: email and code crossfade over `fast`; the active box takes focus */}
      <Animated.View style={fade.style}>
        <View key={fade.shown} style={{ gap: Space.md }}>
          {fade.shown === 'details' ? (
            <>
              <TextField label="Your name" value={c.name} onChangeText={c.setName} placeholder="Alex Rivera" autoCapitalize="words" autoComplete="name" textContentType="name" />
              <TextField label="Email" value={c.email} onChangeText={c.setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" onSubmitEditing={c.send} />
              <Button title={cta} size="lg" onPress={c.send} loading={c.loading} />
            </>
          ) : (
            <>
              <Text style={theme.type.bodySecondary}>We sent a code to {c.email}. It can take a minute.</Text>
              <TextField autoFocus label="Code" value={c.code} onChangeText={c.setCode} placeholder="12345678" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={() => c.verify()} />
              <Button title="Continue" size="lg" onPress={() => c.verify()} loading={c.loading} />
              <Button title={c.wait > 0 ? `Send a new code in ${c.wait}s` : 'Send a new code'} variant="ghost" disabled={c.wait > 0 || c.loading} onPress={c.send} />
              <Button title="Use a different email" variant="ghost" onPress={c.backToDetails} />
            </>
          )}
        </View>
      </Animated.View>
      {!!c.error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{c.error}</Text>}
    </View>
  );
}
