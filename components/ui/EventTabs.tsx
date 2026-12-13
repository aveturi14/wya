import { Motion } from '@/constants/motion';
import { Fonts, Radius, TOUCH } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { haptics } from '@/lib/haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import GlassPill from './GlassPill';

const TRACK_PAD = 3;
// The tabs look 38pt tall, as in the mockups; the slop makes each one a 44pt target
export const TAB_HEIGHT = 38;
export const TAB_SLOP = (TOUCH - TAB_HEIGHT) / 2;

/** Which tab a pill dragged to `x` settles on: the nearest, within the track. */
export function nearestTab(x: number, tabWidth: number, count: number) {
  'worklet';
  if (!tabWidth || count < 1) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(x / tabWidth)));
}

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
  const [trackWidth, setTrackWidth] = useState(0);
  const tabWidth = trackWidth ? (trackWidth - TRACK_PAD * 2) / options.length : 0;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const pillX = useSharedValue(0);
  const dragStartX = useSharedValue(0);
  const dragging = useSharedValue(false);
  // On the web, letting go after a drag also counts as a tap on the tab it started on
  const justDragged = useSharedValue(false);

  useEffect(() => { pillX.set(withSpring(index * tabWidth, Motion.settle)); }, [index, tabWidth, pillX]);

  const selectTab = (i: number) => {
    const o = options[i];
    if (o && o.value !== value) { haptics.select(); onChange(o.value); } else pillX.set(withSpring(index * tabWidth, Motion.settle));
  };
  const settleAfterDrag = (i: number) => {
    justDragged.set(true);
    setTimeout(() => justDragged.set(false), Motion.dragTapGuard);
    selectTab(i);
  };

  const maxX = (options.length - 1) * tabWidth;
  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-8, 8])
    .onStart(() => { dragStartX.set(pillX.get()); dragging.set(true); })
    .onUpdate((e) => { pillX.set(Math.min(maxX, Math.max(0, dragStartX.get() + e.translationX))); })
    // Finalize, not End: a cancelled drag must still settle on a tab (a plain tap never started one)
    .onFinalize(() => {
      if (!dragging.get()) return;
      dragging.set(false);
      runOnJS(settleAfterDrag)(nearestTab(pillX.get(), tabWidth, options.length));
    });

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: pillX.get() }] }));

  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.track, style]} accessibilityRole="tablist" onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
        {tabWidth > 0 && (
          // Layout on the plain wrapper, the transform on the animated view (web gotcha, CLAUDE.md)
          <View pointerEvents="none" style={[styles.pillBox, { width: tabWidth }]}>
            <Animated.View style={[styles.fill, pill]}><GlassPill /></Animated.View>
          </View>
        )}
        {options.map((o, i) => {
          const active = i === index;
          return (
            <Pressable
              key={o.value}
              onPress={() => { if (!justDragged.get()) selectTab(i); }}
              hitSlop={{ top: TAB_SLOP, bottom: TAB_SLOP }}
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
  track: { flexDirection: 'row', padding: TRACK_PAD, borderRadius: Radius.pill, backgroundColor: t.colors.surfaceAlt },
  pillBox: { position: 'absolute', top: TRACK_PAD, bottom: TRACK_PAD, left: TRACK_PAD },
  fill: { flex: 1 },
  tab: { flex: 1, minHeight: TAB_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  // Semibold: thin type loses its edge on glass
  label: { ...t.type.button, fontFamily: Fonts.bodySemiBold, fontSize: 14 },
}));
