import { Fonts, Radius } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { haptics } from '@/lib/haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import GlassPill from './GlassPill';

const PAD = 3;
const SETTLE = { damping: 20, stiffness: 260, overshootClamping: true };

/**
 * An event's tabs (Details · Chat · Money · Photos) with the glass pill (M8): tap a
 * tab, or drag the pill along the track and it settles on the nearest tab when you
 * let go. Sits on the page colour, never on the poster.
 */
export default function EventTabs<T extends string>({ options, value, onChange, style }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const seg = width ? (width - PAD * 2) / options.length : 0;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const dragging = useSharedValue(false);

  useEffect(() => { x.set(withSpring(index * seg, SETTLE)); }, [index, seg, x]);

  // On the web, letting go after a drag also counts as a tap on the tab it started on
  const justDragged = useSharedValue(false);
  const settle = (i: number) => {
    justDragged.set(true);
    setTimeout(() => justDragged.set(false), 300);
    pick(i);
  };
  const pick = (i: number) => {
    const o = options[i];
    if (o && o.value !== value) { haptics.select(); onChange(o.value); } else x.set(withSpring(index * seg, SETTLE));
  };

  const last = (options.length - 1) * seg;
  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-8, 8])
    .onStart(() => { start.set(x.get()); dragging.set(true); })
    .onUpdate((e) => { x.set(Math.min(last, Math.max(0, start.get() + e.translationX))); })
    // Finalize, not End: a cancelled drag must still settle on a tab (a plain tap never started one)
    .onFinalize(() => {
      if (!dragging.get()) return;
      dragging.set(false);
      runOnJS(settle)(seg ? Math.round(x.get() / seg) : 0);
    });

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.track, style]} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {seg > 0 && (
          // Layout on the plain wrapper, the transform on the animated view (web gotcha, CLAUDE.md)
          <View pointerEvents="none" style={[styles.pillBox, { width: seg }]}>
            <Animated.View style={[styles.fill, pill]}><GlassPill /></Animated.View>
          </View>
        )}
        {options.map((o, i) => {
          const active = i === index;
          return (
            <Pressable
              key={o.value}
              onPress={() => { if (!justDragged.get()) pick(i); }}
              hitSlop={{ top: 4, bottom: 4 }}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              aria-selected={active}
            >
              <Text style={[styles.label, { color: active ? theme.colors.text : theme.colors.textSecondary }]} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((t) => ({
  track: { flexDirection: 'row', padding: PAD, borderRadius: Radius.pill, backgroundColor: t.colors.surfaceAlt },
  pillBox: { position: 'absolute', top: PAD, bottom: PAD, left: PAD },
  fill: { flex: 1 },
  tab: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  // Semibold: thin type loses its edge on glass
  label: { fontFamily: Fonts.bodySemiBold, fontSize: 14 },
}));

