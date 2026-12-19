import { Motion } from '@/constants/motion';
import { Easing, withDelay, withTiming } from 'react-native-reanimated';

/**
 * M9, a list's first load: row `i` fades in and rises 6pt, `Motion.stagger` after the
 * one before, capped at six rows (the rest arrive with the sixth). Reanimated skips it
 * under Reduce Motion. Pass it as `entering` only on the first load.
 */
export function rise(i: number) {
  const delay = Math.min(i, 5) * Motion.stagger;
  const timing = { duration: Motion.base, easing: Easing.out(Easing.quad) };
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 6 }] },
      animations: { opacity: withDelay(delay, withTiming(1, timing)), transform: [{ translateY: withDelay(delay, withTiming(0, timing)) }] },
    };
  };
}
