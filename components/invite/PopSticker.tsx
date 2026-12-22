import Sticker from '@/components/ui/Sticker';
import { STICKER_TONES } from '@/constants/eventThemes';
import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

/**
 * A sticker that pops in once (M3, M7): scale 0.6 → 1 and rotate -12° → -6° on a spring
 * (damping 12, stiffness 260), after `delay` ms. With Reduce Motion it just sits there, tilted.
 * Stickers mean news (rule 5): "Hana invited you", "see you there!".
 */
export default function PopSticker({ label, tone = 'light', delay = 0, wobble }: {
  label: string;
  tone?: keyof typeof STICKER_TONES | null; // null: sticker pink
  delay?: number;
  wobble?: boolean; // the occasional idle rock, once it has landed
}) {
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) pop.set(withDelay(delay, withSpring(1, { damping: 12, stiffness: 260 })));
  }, [reduceMotion, delay, pop]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.get() * 4),
    transform: [{ rotate: `${-6 + 6 * pop.get()}deg` }, { scale: 0.6 + 0.4 * pop.get() }],
  }));
  const colours = tone ? STICKER_TONES[tone] : undefined;
  return (
    <Animated.View style={style}>
      <Sticker label={label} bg={colours?.bg} fg={colours?.fg} tilt={-6} wobble={wobble} />
    </Animated.View>
  );
}
