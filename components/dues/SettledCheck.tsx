import { Motion } from '@/constants/motion';
import { useTheme } from '@/hooks/useTheme';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

/**
 * The check on a settled payment (M13). Its stroke is drawn left to right over `Motion.slow`,
 * by sliding a cover off it (transform only; there's no SVG library). Money settles
 * quietly: no confetti, no bounce. With Reduce Motion it just appears.
 */
export default function SettledCheck({ size = 28 }: { size?: number }) {
  const { theme } = useTheme();
  const reduceMotion = useReducedMotion();
  const reveal = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) reveal.set(1);
    else reveal.set(withTiming(1, { duration: Motion.slow, easing: Easing.out(Easing.cubic) }));
  }, [reduceMotion, reveal]);

  const cover = useAnimatedStyle(() => ({ transform: [{ translateX: reveal.get() * size }] }));
  const fill = theme.colors.surfaceAlt;
  const stroke = Math.max(2, Math.round(size / 10));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Settled"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: size * 0.46, height: size * 0.24, marginTop: -size * 0.06,
          borderLeftWidth: stroke, borderBottomWidth: stroke, borderColor: theme.colors.successText,
          transform: [{ rotate: '-45deg' }],
        }}
      />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: size, backgroundColor: fill }, cover]} />
    </View>
  );
}
