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

/**
 * M10, something that turns up after the first load: fades in and rises 8pt (`fast`).
 * Written like `rise`: on the web, FadeInUp with initial values left the view out of the layout.
 */
export function arrive() {
  'worklet';
  const timing = { duration: Motion.fast, easing: Easing.out(Easing.quad) };
  return {
    initialValues: { opacity: 0, transform: [{ translateY: 8 }] },
    animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }] },
  };
}
