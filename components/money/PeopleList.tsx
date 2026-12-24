import { rise } from '@/components/home/rise';
import { Avatar } from '@/components/ui/Avatar';
import Money, { useAmountHeight } from '@/components/ui/Money';
import PressableScale from '@/components/ui/PressableScale';
import { Motion } from '@/constants/motion';
import { Radius, Space } from '@/constants/theme';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { billMoney } from '@/lib/receipts';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { direction, Person, personName } from './people';

/**
 * One row per person (M1, D6): name, what's open, and the netted amount in Geist Mono
 * with "you owe" / "owes you" under it. Green only ever sits next to "owes you".
 */
export default function PeopleList({ people, selectedId, onSelect }: { people: Person[]; selectedId?: string | null; onSelect: (p: Person) => void }) {
  const styles = useStyles();
  // M9, first load only: people who turn up later (a reload, a live change) just appear
  const [firstLoad] = useState(() => new Set(people.map((p) => p.id)));
  return (
    <View style={styles.list}>
      {people.map((p, i) => (
        <Animated.View key={p.id} entering={firstLoad.has(p.id) ? rise(i) : undefined}>
          <PersonRow person={p} selected={p.id === selectedId} onPress={() => onSelect(p)} last={i === people.length - 1} />
        </Animated.View>
      ))}
    </View>
  );
}

function PersonRow({ person: p, selected, onPress, last }: { person: Person; selected: boolean; onPress: () => void; last: boolean }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const large = useLargeText();
  const who = personName(p);
  const words = direction(p.net);
  const status = [
    p.waiting > 0 && `${p.waiting} waiting for you`,
    p.open - p.waiting > 0 && `${p.open - p.waiting} open`,
    p.pending > 0 && `${p.pending} bill${p.pending === 1 ? '' : 's'} being split`,
  ].filter(Boolean).join(' · ') || 'All settled';
  const amount = (
    <View style={large ? styles.under : styles.amount}>
      <AmountSwap cents={Math.abs(p.net)} good={p.net > 0} align={large ? 'left' : 'right'} />
      <Text style={theme.type.caption}>{words}</Text>
    </View>
  );
  return (
    <PressableScale
      onPress={onPress}
      haptic={false}
      scaleTo={0.99}
      style={[styles.row, selected && styles.selected, !last && styles.divider]}
      accessibilityLabel={`${who}: ${p.net === 0 ? 'square' : `${words} ${billMoney(Math.abs(p.net))}`}. ${status}`}
      accessibilityState={{ selected }}
    >
      <Avatar name={p.name} url={p.avatar} seed={p.id} size={36} />
      <View style={styles.text}>
        <Text style={theme.type.value} numberOfLines={large ? undefined : 1}>{who}</Text>
        <Text style={theme.type.caption} numberOfLines={large ? undefined : 1}>{status}</Text>
        {large && amount}
      </View>
      {!large && amount}
    </PressableScale>
  );
}

/** M12: a changed amount crossfades in place. Never counts up, bounces or flashes. */
export function AmountSwap({ cents, good, size = 15, align = 'right' }: { cents: number; good?: boolean; size?: number; align?: 'left' | 'right' | 'center' }) {
  const height = useAmountHeight(size);
  return (
    <View style={{ height, alignSelf: 'stretch', minWidth: size * 5 }}>
      <Animated.View key={cents} style={{ position: 'absolute', left: 0, right: 0 }} entering={FadeIn.duration(Motion.fast)} exiting={FadeOut.duration(Motion.fast)}>
        <Money value={billMoney(cents)} size={size} tone={good && cents > 0 ? 'success' : 'text'} style={{ textAlign: align }} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  list: { backgroundColor: t.colors.surface, borderRadius: Radius.lg, overflow: 'hidden', ...t.shadow(1) },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.md, paddingVertical: Space.md - 2 },
  selected: { backgroundColor: t.colors.surfaceAlt },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.border },
  text: { flex: 1, minWidth: 0, gap: 2 },
  amount: { alignItems: 'flex-end' },
  under: { alignSelf: 'stretch', marginTop: Space.xs },
}));
