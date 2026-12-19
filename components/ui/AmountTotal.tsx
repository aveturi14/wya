import { Motion } from '@/constants/motion';
import { Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { billMoney } from '@/lib/receipts';
import Money from './Money';

const AMOUNT_SIZE = 26;

/**
 * The two numbers at the top of Money (B5, B6): "You owe" and "Owed to you", counting
 * everything, collections included. Ink and Geist Mono, never event colours (rule 8);
 * the words give the direction, so the colour is never the only cue. A changed amount
 * crossfades (M12): the old one fades out as the new one fades in, in place. It never
 * counts up, bounces or flashes. Always with cents ("$20.00"), like every amount on Money.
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
      {/* A fixed-height slot, so the old and new amounts overlap while they crossfade */}
      <View style={styles.slot}>
        <Animated.View key={cents} style={styles.amount} entering={FadeIn.duration(Motion.fast)} exiting={FadeOut.duration(Motion.fast)}>
          <Money value={billMoney(cents)} size={AMOUNT_SIZE} tone={good && cents > 0 ? 'success' : 'text'} />
        </Animated.View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: Space.sm },
  card: { flex: 1, backgroundColor: t.colors.surface, borderRadius: Radius.lg, paddingVertical: Space.md, paddingHorizontal: 14, gap: 2, ...t.shadow(1) },
  // Money's own line height at this size
  slot: { height: Math.round(AMOUNT_SIZE * 1.2) },
  amount: { position: 'absolute', top: 0, left: 0, right: 0 },
}));
