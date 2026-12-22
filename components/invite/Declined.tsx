import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { Motion } from '@/constants/motion';
import { Radius, Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, ReduceMotion, useReducedMotion } from 'react-native-reanimated';

/**
 * After saying no without an account (G6): a kind confirmation, an easy way back to I'm in, and a soft
 * invitation to try wya. Nothing about the event unlocks. M4: the card fades in and rises 8pt (`base`);
 * with Reduce Motion it's a `fast` crossfade. On a laptop it sits in the answer card, so it needs no card of its own.
 */
export default function Declined({ hostFirst, onChangeMind, onMakeEvent }: {
  hostFirst: string;
  onChangeMind: () => void;
  onMakeEvent: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const { isWide } = useLayout();
  // MOTION.md rule 6: with Reduce Motion the move goes but a `fast` crossfade stays, so it must run (Never skip)
  const entering = reduceMotion
    ? FadeIn.duration(Motion.fast).reduceMotion(ReduceMotion.Never)
    : FadeInUp.duration(Motion.base).withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] });

  const done = (
    <View style={{ gap: Space.sm }}>
      <Text style={[theme.type.heading, { textAlign: isWide ? 'left' : 'center' }]} accessibilityRole="header">{hostFirst.charAt(0).toUpperCase() + hostFirst.slice(1)} knows you can&apos;t make it</Text>
      <Text style={[theme.type.bodySecondary, { textAlign: isWide ? 'left' : 'center' }]}>Thanks for the heads-up.</Text>
    </View>
  );

  return (
    <Animated.View entering={entering} style={{ gap: Space.md }}>
      {isWide ? done : <Card style={styles.done}>{done}</Card>}
      <View style={styles.row}>
        <Text style={[theme.type.bodySecondary, { flex: 1 }]}>Changed your mind?</Text>
        <Button title="I'm in after all" variant="soft" size="sm" onPress={onChangeMind} />
      </View>
      <View style={styles.promo}>
        <Text style={theme.type.sectionHeading}>Plans that actually happen</Text>
        <Text style={theme.type.bodySecondary}>wya is free. Make your own event in a minute.</Text>
        <Button title="Make an event" size="sm" onPress={onMakeEvent} style={{ alignSelf: 'flex-start', marginTop: Space.sm }} />
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  done: { alignItems: 'center', paddingVertical: Space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  promo: { backgroundColor: t.colors.surfaceAlt, borderRadius: Radius.lg, padding: Space.lg, gap: 2 },
}));
