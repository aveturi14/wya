import { Motion } from '@/constants/motion';
import { Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Money from './Money';

/**
 * The two numbers at the top of Money (B5, B6): "You owe" and "Owed to you", counting
 * everything, collections included. Ink and Geist Mono, never event colours (rule 8);
 * the words give the direction, so the colour is never the only cue. A changed amount
 * fades in (M12): never counts up, bounces or flashes.
 */
export default function AmountTotal({ oweCents, owedCents }: { oweCents: number; owedCents: number }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Total label="You owe" cents={oweCents} />
      <Total label="Owed to you" cents={owedCents} good />
    </View>
  );
}

function Total({ label, cents, good }: { label: string; cents: number; good?: boolean }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={theme.type.caption}>{label}</Text>
      <Animated.View key={cents} entering={FadeIn.duration(Motion.fast)}>
        <Money cents={cents} size={26} tone={good && cents > 0 ? 'success' : 'text'} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: Space.sm },
  card: { flex: 1, backgroundColor: t.colors.surface, borderRadius: Radius.lg, paddingVertical: Space.md, paddingHorizontal: 14, gap: 2, ...t.shadow(1) },
}));
