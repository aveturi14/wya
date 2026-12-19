import { Motion } from '@/constants/motion';
import { eventLead, StoredTheme } from '@/constants/eventThemes';
import { useTheme } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

/**
 * The soft glow around Home's next-up card (K1, "glows softly against near-black").
 * Each pool fades to nothing at its own box's edge (`closest-side`), so it needs no
 * clipping and never shows a hard edge. M6: breathes on `Motion.glowBreathe`, opacity
 * only (no scale, so it never widens the page); still under Reduce Motion.
 */
export default function CardGlow({ theme: name, top, height }: { theme: StoredTheme; top?: number; height?: number }) {
  const { theme } = useTheme();
  const { lead, side } = eventLead(name);
  const reduceMotion = useReducedMotion();
  const breathe = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) breathe.set(withRepeat(withTiming(1, { duration: Motion.glowBreathe / 2, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [reduceMotion, breathe]);
  const animated = useAnimatedStyle(() => ({ opacity: theme.glowOpacity * (0.75 + 0.25 * breathe.get()) }));
  return (
    <Animated.View
      pointerEvents="none"
      testID="next-up-glow"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, top != null ? { top, height } : StyleSheet.absoluteFill, animated]}
    >
      <View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(closest-side at 35% 50%, ${lead}, transparent)`)]} />
      <View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(closest-side at 70% 45%, ${side}, transparent)`)]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0 },
});
