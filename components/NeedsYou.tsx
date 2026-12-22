import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import ListRow, { IconSquare } from '@/components/ui/ListRow';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Text, View } from 'react-native';

export type NeedsYouItem = {
  key: string;
  // owe: you owe someone · confirm: someone says they paid you · bill: tick what you had (8.18)
  // collect: a collection to confirm, refund or join (stage 1.1) · invite: unanswered invite
  kind: 'owe' | 'confirm' | 'bill' | 'collect' | 'invite';
  title: string;
  subtitle: string;
  action: string;
  onPress: () => void;
  // What the item is about, for grouping ("Sunday gig and 1 more")
  about?: string;
};

// The most urgent first (money, then answers), and never a wall of cards
export const NEEDS_YOU_ORDER: NeedsYouItem['kind'][] = ['owe', 'confirm', 'bill', 'collect', 'invite'];
export const NEEDS_YOU_MAX = 3;

const ICONS: Record<NeedsYouItem['kind'], keyof typeof Ionicons.glyphMap> = {
  owe: 'card-outline',
  confirm: 'checkmark',
  bill: 'receipt-outline',
  collect: 'cash-outline',
  invite: 'mail-outline',
};

// A kind that turns up more than once becomes one row: "Are you coming? · 2", "Sunday gig and 1 more"
const GROUP_TITLES: Partial<Record<NeedsYouItem['kind'], string>> = {
  invite: 'Are you coming?',
  bill: 'What did you have?',
};

function group(items: NeedsYouItem[]): NeedsYouItem[] {
  const out: NeedsYouItem[] = [];
  for (const kind of NEEDS_YOU_ORDER) {
    const same = items.filter((i) => i.kind === kind);
    if (same.length === 0) continue;
    // Debts, payments and collections stay one per row: each is a different person, amount or plan
    if (same.length === 1 || !GROUP_TITLES[kind]) { out.push(...same); continue; }
    const first = same[0];
    out.push({
      ...first,
      key: `group:${kind}`,
      title: `${GROUP_TITLES[kind]} · ${same.length}`,
      subtitle: `${first.about ?? first.subtitle} and ${same.length - 1} more`,
    });
  }
  return out;
}

/** Things waiting on you, at the top of Home (K1) or in its side column (D5). Nothing when there's nothing to do. */
export default function NeedsYou({ items, heading = false }: { items: NeedsYouItem[]; heading?: boolean }) {
  const { theme } = useTheme();
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const grouped = group(items);
  const shown = all ? grouped : grouped.slice(0, NEEDS_YOU_MAX);
  const tint = (kind: NeedsYouItem['kind']) =>
    kind === 'owe' ? theme.colors.warningText : kind === 'confirm' ? theme.colors.successText : undefined;
  return (
    <View style={{ gap: Space.sm }}>
      {heading && <Text style={theme.type.label} accessibilityRole="header">Needs you</Text>}
      {shown.map((item) => (
        <Card key={item.key} padded={false}>
          <ListRow
            leading={<IconSquare icon={ICONS[item.kind]} color={tint(item.kind)} />}
            title={item.title}
            subtitle={item.subtitle}
            subtitleLines={2}
            onPress={item.onPress}
            // Paying is the one filled button: money is always ink (rule 8)
            trailing={<Button title={item.action} size="sm" variant={item.kind === 'owe' ? 'primary' : 'soft'} onPress={item.onPress} accessibilityLabel={`${item.action}: ${item.title}`} />}
          />
        </Card>
      ))}
      {grouped.length > NEEDS_YOU_MAX && (
        <Button title={all ? 'Show fewer' : `See all ${grouped.length}`} variant="ghost" size="sm" onPress={() => setAll(!all)} />
      )}
    </View>
  );
}
