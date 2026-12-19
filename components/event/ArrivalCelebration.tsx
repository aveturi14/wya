import PopSticker from '@/components/invite/PopSticker';
import Confetti from '@/components/ui/Confetti';
import { useTopInset } from '@/components/ui/TabScreen';
import { Motion } from '@/constants/motion';
import { Space } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

const STAY = 4000; // the sticker is news, so it leaves after a few seconds

/**
 * M3, the part after the code: a guest who just said "I'm in" arrives on the event with a
 * success haptic, a confetti burst in the event's colours and a "see you there!" sticker that
 * pops in 150 ms later. It fires once, when it mounts (the event takes the arrival state once, so a
 * reload doesn't repeat it). Confetti already stays away with Reduce Motion; the sticker then just appears.
 * (The status line and the address reveal come from the page itself, which already shows
 * the answered state.)
 */
export default function ArrivalCelebration({ colors }: { colors: string[] }) {
  const inset = useTopInset();
  const [sticker, setSticker] = useState(true);
  useEffect(() => {
    haptics.success();
    const hide = setTimeout(() => setSticker(false), STAY);
    return () => clearTimeout(hide);
  }, []);
  return (
    <>
      <Confetti burstKey={1} colors={colors} />
      {sticker && (
        <Animated.View exiting={FadeOut.duration(Motion.base)} style={[styles.layer, { top: inset + Space.xxxl }]} testID="arrival-sticker">
          <View style={styles.spot}><PopSticker label="see you there!" tone="lime" delay={150} /></View>
        </Animated.View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', right: Space.lg, pointerEvents: 'none' },
  spot: { alignItems: 'flex-end' },
});
