import { QuietLink } from '@/components/LinkParts';
import Button from '@/components/ui/Button';
import { Motion } from '@/constants/motion';
import { Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion, useReducedMotion, withTiming } from 'react-native-reanimated';

/**
 * What a link says once there's nothing left to answer (W3, W4, a stopped link): the words in the
 * middle and the buttons at the foot. On a laptop it fills the right card.
 */
export function Outcome({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <View style={{ flexGrow: 1, gap: Space.md }}>
      <View style={styles.words}>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        <Text style={[theme.type.bodySecondary, styles.body]}>{body}</Text>
      </View>
      <View style={styles.foot}>{children}</View>
    </View>
  );
}

// Written like `rise`, so phones only: the web drops it (FadeInUp with initial values left the view out of the layout there)
function cardIn() {
  'worklet';
  const timing = { duration: Motion.base, easing: Easing.out(Easing.quad) };
  return {
    initialValues: { opacity: 0, transform: [{ translateY: 8 }] },
    animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }] },
  };
}

/**
 * After saying no without an account (W4): a kind confirmation, an easy way back to I'm in, and a quiet
 * invitation to try wya. Nothing about the event unlocks. M4: on a phone it fades in and rises 8pt
 * (`base`); with Reduce Motion it's a `fast` crossfade, on the web too.
 */
export default function Declined({ hostFirst, onChangeMind, onMakeEvent }: {
  hostFirst: string;
  onChangeMind: () => void;
  onMakeEvent: () => void;
}) {
  const reduceMotion = useReducedMotion();
  // MOTION.md rule 6: with Reduce Motion the move goes but a `fast` crossfade stays, so it must run (Never skip)
  const entering = reduceMotion ? FadeIn.duration(Motion.fast).reduceMotion(ReduceMotion.Never) : cardIn;
  return (
    <Animated.View entering={entering} style={{ flexGrow: 1 }}>
      <Outcome title={`${hostFirst.charAt(0).toUpperCase() + hostFirst.slice(1)} knows you can't make it`} body="Thanks for the heads-up.">
        <Button title="I'm in after all" variant="soft" size="xl" onPress={onChangeMind} style={{ minHeight: 52 }} />
        <QuietLink title="Make your own event" onPress={onMakeEvent} />
      </Outcome>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  // 38 under the small card
  words: { alignItems: 'center', paddingTop: 26, paddingBottom: Space.sm, paddingHorizontal: 20, gap: Space.sm },
  title: { ...t.type.heading, fontSize: 23, lineHeight: 27, letterSpacing: -0.8, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 23, textAlign: 'center' },
  foot: { marginTop: 'auto', gap: 14 },
}));
