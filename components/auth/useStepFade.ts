import { Motion } from '@/constants/motion';
import { useEffect, useState } from 'react';
import { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/**
 * M20: the email and code steps crossfade both ways over `fast`. The old step fades out before the new
 * one is drawn, so the two never stack and a sheet only changes height while nothing is visible.
 * Draw `shown`, not `step`. Put `style` on an Animated.View with no layout styles of its own.
 */
export function useStepFade<T extends string>(step: T) {
  const [shown, setShown] = useState(step);
  const opacity = useSharedValue(1);
  useEffect(() => {
    // A fade is what Reduce Motion asks for, so it runs there too
    const half = { duration: Motion.fast / 2, reduceMotion: ReduceMotion.Never };
    if (step === shown) { opacity.set(withTiming(1, half)); return; }
    opacity.set(withTiming(0, half));
    const id = setTimeout(() => setShown(step), half.duration);
    return () => clearTimeout(id);
  }, [step, shown, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return { shown, style };
}
