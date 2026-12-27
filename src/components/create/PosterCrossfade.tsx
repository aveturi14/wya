import Poster from '@/components/ui/Poster';
import { Motion } from '@/constants/motion';
import { ComponentProps, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

/** M15: picking a look crossfades the poster's colours over `base`; with Reduce Motion it is a `fast` crossfade. */
export const crossfadeMs = (reduceMotion: boolean) => (reduceMotion ? Motion.fast : Motion.base);

/**
 * The create preview poster. When its look changes, the old look stays underneath and the
 * new one fades in on top (opacity only), then the old one is dropped. Typing in the title
 * never animates: only a change of `theme` does.
 */
export default function PosterCrossfade({ theme, height, ...rest }: ComponentProps<typeof Poster> & { height: number }) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(theme);
  const [previous, setPrevious] = useState<typeof theme | null>(null);
  const opacity = useSharedValue(1);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const ms = crossfadeMs(reduceMotion);

  // A new look: keep the old one underneath (set during render, so there is never a frame without it)
  if (theme !== shown) {
    setPrevious(shown);
    setShown(theme);
  }
  useEffect(() => {
    if (!previous) return;
    opacity.set(0);
    opacity.set(withTiming(1, { duration: ms }));
    const done = setTimeout(() => setPrevious(null), ms + 50);
    return () => clearTimeout(done);
  }, [previous, ms, opacity]);

  return (
    <View style={{ height }}>
      {previous && <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="poster-previous" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Poster {...rest} theme={previous} height={height} wobble={false} /></View>}
      <Animated.View style={fade}><Poster {...rest} theme={theme} height={height} /></Animated.View>
    </View>
  );
}
