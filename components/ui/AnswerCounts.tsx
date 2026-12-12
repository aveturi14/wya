import { Motion } from '@/constants/motion';
import { Fonts, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export type Counts = { going: number; maybe: number; waiting: number; notGoing: number };

/**
 * Who's coming at a glance (H5): four counts and a bar. The bar's parts are in, maybe
 * and waiting; what's left of the track is "can't". Every count is written out, so
 * the colours never carry the meaning alone, and the parts add up to the total (rule 11).
 */
export default function AnswerCounts({ counts }: { counts: Counts }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const c = theme.colors;
  const total = counts.going + counts.maybe + counts.waiting + counts.notGoing;
  const share = (n: number) => (total ? n / total : 0);
  const items: [string, number][] = [['in', counts.going], ['maybe', counts.maybe], ['waiting', counts.waiting], ["can't", counts.notGoing]];
  return (
    <View accessible accessibilityLabel={items.map(([l, n]) => `${n} ${l}`).join(', ')}>
      <View style={styles.counts}>
        {items.map(([label, n]) => (
          <View key={label} style={styles.count}>
            <Text style={styles.number}>{n}</Text>
            <Text style={theme.type.micro}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.meter}>
        <Part share={share(counts.going)} color={c.success} />
        <Part share={share(counts.maybe)} color={c.warning} />
        <Part share={share(counts.waiting)} color={c.lineStrong} />
      </View>
    </View>
  );
}

// M11: grows from 0 on first appearance (slow), later changes move between values (base)
function Part({ share, color }: { share: number; color: string }) {
  const w = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    w.value = withTiming(share, { duration: first.current ? Motion.slow : Motion.base, easing: Easing.out(Easing.quad) });
    first.current = false;
  }, [share, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <Animated.View style={[{ height: '100%', backgroundColor: color }, style]} />;
}

const useStyles = makeStyles((t) => ({
  counts: { flexDirection: 'row', gap: Space.xs },
  count: { flex: 1, alignItems: 'center' },
  number: { fontFamily: Fonts.mono, fontSize: 20, lineHeight: 24, color: t.colors.text, fontVariant: ['tabular-nums'] },
  meter: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt, marginTop: Space.sm },
}));
