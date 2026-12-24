import CodeBoxes, { CODE_LENGTH } from '@/components/auth/CodeBoxes';
import { useEmailCode } from '@/components/auth/useEmailCode';
import { useStepFade } from '@/components/auth/useStepFade';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import PressableScale from '@/components/ui/PressableScale';
import TextField from '@/components/ui/TextField';
import { Answer } from '@/components/ui/AnswerButtons';
import { Motion } from '@/constants/motion';
import { Fonts, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { haptics } from '@/lib/haptics';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * "Save your answer" (G2) and "Check your email" (G3): the invite's sign-in, in a plain sheet
 * (a centred dialog on a laptop) so nothing is typed on top of the poster (rule 6). The caller
 * owns the chosen answer, so it survives the code step and the session that follows; the sign-in
 * itself is `useEmailCode`, shared with EmailCodeSignIn. M20: the email and code steps crossfade in
 * place, the active input takes focus, and "Change email" brings back the same name and address.
 */
export default function SaveAnswerSheet({ visible, onClose, answer, eventTitle, hostFirst, requiresApproval }: {
  visible: boolean;
  onClose: () => void;
  answer: Answer;
  eventTitle: string;
  hostFirst: string;
  requiresApproval: boolean;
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

  const what = answer === 'going' ? `You're in for ${eventTitle}.` : answer === 'maybe' ? `You're a maybe for ${eventTitle}.` : `You can't make it to ${eventTitle}.`;
  const approval = requiresApproval && answer !== 'not_going' ? ` ${hostFirst} approves new guests, so this asks to join.` : '';
  const accent = { fontFamily: Fonts.serif, fontSize: 24 };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      centeredOnWide
      title={
        <Text style={theme.type.heading} accessibilityRole="header">
          {fade.shown === 'details' ? <>Save your <Text style={accent}>answer</Text></> : <>Check your <Text style={accent}>email</Text></>}
        </Text>
      }
    >
      <Animated.View style={fade.style}>
        <View key={fade.shown} style={{ gap: Space.md }}>
          {fade.shown === 'details' ? (
            <>
              <Text style={theme.type.bodySecondary}>{what}{approval} Tell {hostFirst} who you are; we'll email you a code, no password.</Text>
              <TextField label="Your name" value={c.name} onChangeText={c.setName} placeholder="Alex Rivera" autoCapitalize="words" autoComplete="name" textContentType="name" autoFocus={!focusEmail} returnKeyType="next" />
              <TextField key={focusKey} label="Email" value={c.email} onChangeText={c.setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" autoFocus={focusEmail} returnKeyType="send" onSubmitEditing={send} />
              <Button title="Email me a code" size="lg" onPress={send} loading={c.loading} />
              <Text style={[theme.type.caption, { textAlign: 'center' }]}>Already used wya? Same email, same account.</Text>
            </>
          ) : (
            <>
              <Text style={theme.type.bodySecondary}>
                We sent an {CODE_LENGTH}-digit code to <Text style={{ color: theme.colors.text, fontFamily: Fonts.bodySemiBold }}>{c.email}</Text>.
              </Text>
              <Animated.View style={shakeStyle}>
                <CodeBoxes key={focusKey} value={c.code} onChange={c.setCode} onFull={c.verify} onSubmit={() => c.verify()} disabled={c.loading} />
              </Animated.View>
              <Text style={theme.type.caption}>It can take a minute. On iPhone, Mail fills the code in.</Text>
              <Button title="Confirm" size="lg" onPress={() => c.verify()} loading={c.loading} disabled={c.code.length < CODE_LENGTH} />
              <View style={styles.links}>
                <PressableScale onPress={send} disabled={c.wait > 0 || c.loading} haptic={false} style={styles.link} accessibilityRole="button" accessibilityLabel={c.wait > 0 ? `Resend in ${clock(c.wait)}` : 'Resend code'}>
                  <Text style={[styles.linkText, c.wait > 0 && { color: theme.colors.textMuted }]}>{c.wait > 0 ? `Resend in ${clock(c.wait)}` : 'Resend code'}</Text>
                </PressableScale>
                <PressableScale onPress={changeEmail} haptic={false} style={styles.link} accessibilityRole="button" accessibilityLabel="Change email">
                  <Text style={styles.linkText}>Change email</Text>
                </PressableScale>
              </View>
            </>
          )}
          {!!c.error && <Text style={[theme.type.caption, { color: theme.colors.dangerText }]} accessibilityRole="alert">{c.error}</Text>}
        </View>
      </Animated.View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  links: { flexDirection: 'row', justifyContent: 'center', gap: Space.lg },
  link: { minHeight: 44, paddingHorizontal: Space.sm, alignItems: 'center', justifyContent: 'center' },
  linkText: { ...t.type.button, fontSize: 14, color: t.colors.text },
}));
