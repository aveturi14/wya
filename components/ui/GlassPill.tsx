import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

/** Reduce Transparency (iOS setting, or the browser's prefers-reduced-transparency). */
export function useReduceTransparency() {
  const query = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-transparency: reduce)') : undefined);
  const [on, setOn] = useState(() => !!query()?.matches);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const mq = query();
      if (!mq) return;
      const change = (e: MediaQueryListEvent) => setOn(e.matches);
      mq.addEventListener?.('change', change);
      return () => mq.removeEventListener?.('change', change);
    }
    AccessibilityInfo.isReduceTransparencyEnabled?.().then(setOn).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', setOn);
    return () => sub?.remove();
  }, []);
  return on;
}

// "#0B0B0D" at 55% → rgba(), for the ring
const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

/**
 * wya's glass (MOTION.md, "Glass", decisions 11 and 12): fill, shine, ring and depth,
 * drawn from plain layers with no blur, so it looks the same on iPhone and the web.
 * Only the event tab slider and the calendar's selected day use it. It fills its
 * parent; move it with a transform, never by changing its layers.
 */
export default function GlassPill({ style, radius = Radius.pill }: { style?: StyleProp<ViewStyle>; radius?: number }) {
  const { theme } = useTheme();
  const solid = useReduceTransparency();
  const c = theme.colors;
  const dark = theme.isDark;
  const fill = solid ? (dark ? c.surfaceAlt : c.surface) : `rgba(255, 255, 255, ${dark ? 0.14 : 0.68})`;
  const depth = dark
    ? 'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px 1px 3px rgba(0, 0, 0, 0.2)'
    : 'inset 0px 1px 1px rgba(255, 255, 255, 0.88), inset 0px -2px 2px rgba(86, 75, 112, 0.17), 0px 2px 4px rgba(0, 0, 0, 0.15)';
  return (
    <View
      pointerEvents="none"
      testID="glass-pill"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, backgroundColor: fill, borderWidth: 1.5, borderColor: alpha(c.text, 0.55), boxShadow: depth },
        style,
      ]}
    >
      {!solid && <View style={[StyleSheet.absoluteFill, { borderRadius: radius }, gradient(`linear-gradient(155deg, rgba(255, 255, 255, ${dark ? 0.06 : 0.35}), transparent 45%)`)]} />}
    </View>
  );
}
