import CodeBoxes, { CODE_LENGTH } from '@/components/auth/CodeBoxes';
import { useEmailCode } from '@/components/auth/useEmailCode';
import { useStepFade } from '@/components/auth/useStepFade';
import Button from '@/components/ui/Button';
import PressableScale from '@/components/ui/PressableScale';
import Sheet from '@/components/ui/Sheet';
import TextField from '@/components/ui/TextField';
import { Motion } from '@/constants/motion';
import { Fonts, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { haptics } from '@/lib/haptics';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

/**
 * Passwordless sign-in for guests (#96) on a link page: name and email (W1), then the code we send
 * (W2), in a plain sheet (a centred dialog on a laptop) so nothing is typed on top of the page
 * (rule 6). The collection link uses it as it is; the invite's "Save your answer" passes its own
 * words. The sign-in itself is `useEmailCode`. It's a normal account (new, or the existing one for
 * that email), so every access rule still applies; a session appearing is the signal for the caller.
 * The eighth digit signs in, so there is no button. Closing the sheet keeps the step. M20: the email
 * and code steps crossfade in place, the active input takes focus, and "Change email" brings back the
 * same name and address.
 */
export default function EmailCodeSignIn({ visible, onClose, lead = "You're nearly", accent = 'in', sub = "We'll email you a code, no password." }: {
  visible: boolean;
  onClose: () => void;
  // The first step's heading (the last word is in serif italic) and the line under it
  lead?: string;
  accent?: string;
  sub?: string;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  // Bumped to put a fresh, focused input on screen (a new code, or back to the email)
  const [focusKey, setFocusKey] = useState(0);
  const [focusEmail, setFocusEmail] = useState(false);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  const c = useEmailCode({
    minLength: CODE_LENGTH,
    maxLength: CODE_LENGTH,
    shortMessage: `Enter the ${CODE_LENGTH}-digit code from the email`,
    // M18: one shake (not with Reduce Motion), an error buzz, then the boxes clear for another go
    onWrongCode: () => {
      haptics.warning();
      if (!reduceMotion) {
        const move = (x: number) => withTiming(x, { duration: Motion.fast / 6 });
        shake.set(withSequence(move(6), move(-6), move(6), move(-6), move(6), move(-6), move(0)));
      }
      c.setCodeState('');
    },
  });

  const fade = useStepFade(c.step);
  const send = async () => { if (await c.send()) setFocusKey((k) => k + 1); };
  const changeEmail = () => { c.backToDetails(); setFocusEmail(true); setFocusKey((k) => k + 1); };

  const error = !!c.error && <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">{c.error}</Text>;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      centeredOnWide
      title={
        <Text style={styles.heading} accessibilityRole="header">
          {fade.shown === 'details' ? <>{lead} <Text style={styles.accent}>{accent}</Text></> : <>Check your <Text style={styles.accent}>email</Text></>}
        </Text>
      }
      contentStyle={styles.content}
    >
      <Animated.View style={fade.style}>
        <View key={fade.shown} style={{ gap: Space.md }}>
          {fade.shown === 'details' ? (
            <>
              <Text style={styles.sub}>{sub}</Text>
              <TextField sheet label="Your name" value={c.name} onChangeText={c.setName} placeholder="Alex Rivera" autoCapitalize="words" autoComplete="name" textContentType="name" autoFocus={!focusEmail} returnKeyType="next" />
              <TextField sheet key={focusKey} label="Email" value={c.email} onChangeText={c.setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" autoFocus={focusEmail} returnKeyType="send" onSubmitEditing={send} />
              {error}
              <Button title="Email me a code" size="xl" onPress={send} loading={c.loading} style={{ marginTop: 2 }} />
            </>
          ) : (
            <>
              <Text style={styles.sub}>Sent to {c.email}</Text>
              <Animated.View style={[{ marginTop: Space.xs }, shakeStyle]}>
                <CodeBoxes key={focusKey} value={c.code} onChange={c.setCode} onFull={c.verify} onSubmit={() => c.verify()} disabled={c.loading} />
              </Animated.View>
              {error}
              <View style={styles.links}>
                {c.loading ? <ActivityIndicator size="small" color={theme.colors.textSecondary} accessibilityLabel="Checking" />
                  : c.wait > 0 ? <Text style={styles.wait}>Send a new code in {c.wait}s</Text>
                    : <Link title="Send a new code" onPress={send} />}
                <Link title="Change email" onPress={changeEmail} strong />
              </View>
              {/* The digits stay after a dropped connection, and there is no button to send them again */}
              {!!c.error && !c.loading && c.code.length === CODE_LENGTH && <Link title="Try again" onPress={() => c.verify()} strong />}
            </>
          )}
        </View>
      </Animated.View>
    </Sheet>
  );
}

/** A tapped line of words: 20 high in the layout, 44 to the finger. */
function Link({ title, onPress, strong }: { title: string; onPress: () => void; strong?: boolean }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} haptic={false} style={styles.link} accessibilityRole="button" accessibilityLabel={title}>
      <Text style={[styles.wait, strong && styles.strong]}>{title}</Text>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  // The drawing's 20 side margin: the sheet itself pads 16
  content: { paddingHorizontal: 20 },
  heading: { ...t.type.heading, fontSize: 23, lineHeight: 28, letterSpacing: -0.8, paddingHorizontal: Space.xs },
  accent: { fontFamily: Fonts.serif, fontSize: 28, letterSpacing: 0 },
  sub: { ...t.type.bodySecondary, lineHeight: 21 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: Space.md, marginTop: 6 },
  link: { paddingVertical: 12, marginVertical: -12, alignSelf: 'flex-start' },
  wait: { ...t.type.value, color: t.colors.textSecondary },
  strong: { color: t.colors.text },
  error: { ...t.type.value, fontSize: 14, color: t.colors.dangerText },
}));
