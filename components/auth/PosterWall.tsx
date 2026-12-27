import Poster from '@/components/ui/Poster';
import { Motion } from '@/constants/motion';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

// Made-up plans: [title, theme, biggest title size, the serif line over it]
const COLUMNS: [string, string, number, string?][][] = [
  [['Pub trivia', 'lime', 30], ['Rooftop night', 'sunset', 30], ['Movie club', 'midnight', 30]],
  [['30', 'violet', 70, 'Jess turns'], ['Beach day', 'ocean', 30], ['Taco night', 'tomato', 30]],
  [['Lantern dinner', 'peach', 30], ['Ski trip', 'ocean', 30], ['Karaoke', 'violet', 30]],
];
const HEIGHT = 210;
const GAP = 10;
const LOOP = 3 * (HEIGHT + GAP); // one set of a column: after this far the next copy is in the same place

/**
 * The moving posters behind signing in on a phone (#426): three tilted columns, the middle
 * one running the other way. Decoration only, so it takes no taps and screen readers skip it.
 * Still with Reduce Motion on.
 */
export default function PosterWall() {
  return (
    <View style={styles.wall} pointerEvents="none" aria-hidden>
      <View style={styles.row}>
        {COLUMNS.map((posters, i) => <Column key={i} posters={posters} down={i === 1} duration={i === 2 ? Motion.wallLoopSlow : Motion.wallLoop} />)}
      </View>
    </View>
  );
}

function Column({ posters, down, duration }: { posters: (typeof COLUMNS)[number]; down: boolean; duration: number }) {
  const still = useReducedMotion();
  const y = useSharedValue(down ? -LOOP : 0);

  useEffect(() => {
    if (still) return;
    y.set(withRepeat(withTiming(down ? 0 : -LOOP, { duration, easing: Easing.linear }), -1, false));
  }, [still, down, duration, y]);

  const moving = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  // Three copies: one scrolls away while two still cover the tallest phone
  return (
    <Animated.View style={[styles.column, down && styles.staggered, moving]}>
      {[0, 1, 2].flatMap((copy) => posters.map(([title, theme, size, line]) => (
        <View key={`${copy}-${title}`} style={styles.slot}>
          <Poster title={title} theme={theme} line={line} height={HEIGHT} maxTitleSize={size} radius={20} lift={false} wobble={false} />
        </View>
      )))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wall: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  // Wider than the screen, so the tilt leaves no bare corner
  row: { position: 'absolute', top: -60, left: -46, right: -46, flexDirection: 'row', gap: GAP, transform: [{ rotate: '-7deg' }], transformOrigin: '50% 300px' },
  column: { flex: 1 },
  staggered: { marginTop: -90 },
  slot: { marginBottom: GAP },
});
