import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { gradient } from '@/lib/gradient';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

// Reduce Transparency: the iOS setting, or the browser's prefers-reduced-transparency
function useReduceTransparency() {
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

/**
 * wya's glass (MOTION.md, "Glass", decisions 11 and 12): fill, shine, ring and depth,
 * drawn from plain layers with no blur, so it looks the same on iPhone and the web.
 * Only the event tab slider and the calendar's selected day use it. It fills its
 * parent; move it with a transform, never by changing its layers. With Reduce
 * Transparency the fill turns solid and the shine goes; the ring and depth stay.
 */
export default function GlassPill() {
  const { theme } = useTheme();
  const solid = useReduceTransparency();
  const c = theme.colors;
  const dark = theme.isDark;
  const depth = dark
    ? 'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px 1px 3px rgba(0, 0, 0, 0.2)'
    : 'inset 0px 1px 1px rgba(255, 255, 255, 0.88), inset 0px -2px 2px rgba(86, 75, 112, 0.17), 0px 2px 4px rgba(0, 0, 0, 0.15)';
  return (
    <View
      pointerEvents="none"
      testID="glass-pill"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: Radius.pill, backgroundColor: solid ? (dark ? c.surfaceAlt : c.surface) : c.glassFill, borderWidth: 1.5, borderColor: c.glassRing, boxShadow: depth },
      ]}
    >
      {!solid && <View style={[StyleSheet.absoluteFill, { borderRadius: Radius.pill }, gradient(`linear-gradient(155deg, rgba(255, 255, 255, ${dark ? 0.06 : 0.35}), transparent 45%)`)]} />}
    </View>
  );
}
