import CodeBoxes, { CODE_LENGTH } from '@/components/auth/CodeBoxes';
import { useEmailCode } from '@/components/auth/useEmailCode';
import { useStepFade } from '@/components/auth/useStepFade';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { Fonts, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { haptics } from '@/lib/haptics';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

/**
 * Passwordless sign-in for guests (#96) on the collection link (app/c/[code].tsx): name + email,
 * then the code we send, in a sheet like the invite's (#426). The logic is `useEmailCode`, shared
 * with "Save your answer". It's a normal account (new, or the existing one for that email), so every
 * access rule still applies. A session appearing is the signal for the caller; nothing is returned.
 * Closing the sheet keeps the step, so the code box is still there on the way back.
 */
export default function EmailCodeSignIn({ visible, onClose, cta = 'Email me a code' }: { visible: boolean; onClose: () => void; cta?: string }) {
  const { theme } = useTheme();
  const c = useEmailCode({
    minLength: CODE_LENGTH,
    maxLength: CODE_LENGTH,
    shortMessage: `Enter the ${CODE_LENGTH}-digit code from the email`,
    onWrongCode: () => { haptics.warning(); c.setCodeState(''); },
  });

  const fade = useStepFade(c.step);
  const accent = { fontFamily: Fonts.serif, fontSize: 24 };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      centeredOnWide
      title={
        <Text style={theme.type.heading} accessibilityRole="header">
          {fade.shown === 'details' ? <>You&apos;re nearly <Text style={accent}>in</Text></> : <>Check your <Text style={accent}>email</Text></>}
        </Text>
      }
    >
      {/* M20: email and code crossfade over `fast`; the active box takes focus */}
      <Animated.View style={fade.style}>
        <View key={fade.shown} style={{ gap: Space.md }}>
          {fade.shown === 'details' ? (
            <>
              <TextField label="Your name" value={c.name} onChangeText={c.setName} placeholder="Alex Rivera" autoFocus autoCapitalize="words" autoComplete="name" textContentType="name" />
              <TextField label="Email" value={c.email} onChangeText={c.setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" onSubmitEditing={c.send} />
              <Button title={cta} size="lg" onPress={c.send} loading={c.loading} />
            </>
          ) : (
            <>
              <Text style={theme.type.bodySecondary}>We sent an {CODE_LENGTH}-digit code to {c.email}. It can take a minute.</Text>
              <CodeBoxes value={c.code} onChange={c.setCode} onFull={c.verify} onSubmit={() => c.verify()} disabled={c.loading} />
              <Button title="Continue" size="lg" onPress={() => c.verify()} loading={c.loading} />
              <Button title={c.wait > 0 ? `Send a new code in ${c.wait}s` : 'Send a new code'} variant="ghost" disabled={c.wait > 0 || c.loading} onPress={c.send} />
              <Button title="Use a different email" variant="ghost" onPress={c.backToDetails} />
            </>
          )}
          {!!c.error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{c.error}</Text>}
        </View>
      </Animated.View>
    </Sheet>
  );
}
