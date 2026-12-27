import { Motion } from '@/constants/motion';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useEffect, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

// Replies to "wya" (where you at), in this order and with these line breaks
export const ANSWERS = [
  'rooftop,\nfrom 8. bring\na jacket',
  "Nonna's\nat 7, table\nfor nine",
  'the beach.\nGus has\nthe esky',
  'ten minutes\naway, save\nme a seat',
];
// The words are already huge: with the largest text they stop here
const LARGEST = 1.2;

/**
 * Sign-in's "wya." with a changing italic answer under it (L1 and L6, #433). The answers are
 * decoration, so screen readers skip them; with Reduce Motion on the first one just stays.
 */
export default function Answers({ wide }: { wide?: boolean }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const still = useReducedMotion();
  const [index, setIndex] = useState(0);
  const opacity = useSharedValue(1);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  useEffect(() => {
    if (still) return;
    const timing = { duration: Motion.answerFade };
    opacity.set(withTiming(1, timing)); // the first is there already
    const out = setTimeout(() => opacity.set(withTiming(0, timing)), Motion.answerEvery - Motion.answerFade);
    const next = setTimeout(() => setIndex((i) => (i + 1) % ANSWERS.length), Motion.answerEvery);
    return () => { clearTimeout(out); clearTimeout(next); };
  }, [index, still, opacity]);

  const size = wide ? 92 : 60;
  const scale = Math.min(fontScale, LARGEST);
  // Set this tight, iPhone and the web clip the tops and tails; this room around the words keeps them
  const room = size * 0.2 * scale;
  return (
    <View style={{ gap: wide ? 6 : 8 }}>
      <Text style={[theme.type.hero, { fontSize: size, lineHeight: size, letterSpacing: size * -0.055 }]} maxFontSizeMultiplier={LARGEST} accessibilityRole="header">
        wya<Text style={styles.dot}>.</Text>
      </Text>
      {/* A fixed box, so the page never moves as the answers change */}
      <View style={{ height: (wide ? 290 : 200) * scale }} aria-hidden>
        <View style={{ marginTop: -room }}>
          <Animated.View style={fade}>
            <Text
              // Top and bottom by name: the accent style's own paddingBottom (TEXT_FIX) would beat paddingVertical
              style={[theme.type.accent, { fontSize: size, lineHeight: wide ? 90 : size, letterSpacing: size * -0.025, paddingTop: room, paddingBottom: room }]}
              maxFontSizeMultiplier={LARGEST} numberOfLines={3} adjustsFontSizeToFit
            >
              {ANSWERS[index]}
            </Text>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  dot: { color: t.colors.secondary },
}));
