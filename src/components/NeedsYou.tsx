import Button from '@/components/ui/Button';
import ListRow, { IconSquare, ListGroup } from '@/components/ui/ListRow';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

export type NeedsYouItem = {
  key: string;
  // moved: a new date to answer (#581)
  // owe: you owe someone · confirm: someone says they paid you · bill: tick what you had (8.18)
  // collect: a collection to confirm, refund or join (stage 1.1) · invite: unanswered invite
  kind: 'moved' | 'owe' | 'confirm' | 'bill' | 'collect' | 'invite';
  title: string;
  subtitle: string;
  action: string;
  onPress: () => void;
  // What the item is about: its event or plan, named when rows of a kind are grouped
  about?: string;
};

// A new date first: you may be expected somewhere you can't be. Then money, then other answers
export const NEEDS_YOU_ORDER: NeedsYouItem['kind'][] = ['moved', 'owe', 'confirm', 'bill', 'collect', 'invite'];

const ICONS: Record<NeedsYouItem['kind'], keyof typeof Ionicons.glyphMap> = {
  moved: 'calendar-outline',
  owe: 'card-outline',
  confirm: 'checkmark',
  bill: 'receipt-outline',
  collect: 'cash-outline',
  invite: 'mail-outline',
};

// Rows of these kinds all say the same thing, so their group counts them in the title
const COUNTED: Partial<Record<NeedsYouItem['kind'], string>> = {
  moved: 'Still coming?',
  invite: 'Are you coming?',
  bill: 'What did you have?',
};

// One row per kind, so invites aren't hidden behind debts. It opens the first one.
function group(items: NeedsYouItem[]): NeedsYouItem[] {
  return NEEDS_YOU_ORDER.flatMap((kind) => {
    const [first, ...rest] = items.filter((i) => i.kind === kind);
    if (!first) return [];
    if (rest.length === 0) return [first];
    const about = first.about ?? first.subtitle;
    const counted = COUNTED[kind];
    return [{
      ...first,
      key: `group:${kind}`,
      title: counted ? `${counted} · ${rest.length + 1}` : first.title,
      subtitle: counted ? `${about} and ${rest.length} more${kind === 'moved' ? ' changed date' : ''}` : `${about} · and ${rest.length} more`,
    }];
  });
}

/** Things waiting on you, at the top of Home or in its side column. Nothing when there's nothing to do. */
export default function NeedsYou({ items, heading = false }: { items: NeedsYouItem[]; heading?: boolean }) {
  const { theme } = useTheme();
  if (items.length === 0) return null;
  const tint = (kind: NeedsYouItem['kind']) =>
    kind === 'owe' ? theme.colors.warningText : kind === 'confirm' ? theme.colors.successText : undefined;
  return (
    <View style={{ gap: Space.sm }}>
      {heading && <Text style={theme.type.label} accessibilityRole="header">Needs you</Text>}
      <ListGroup>
        {group(items).map((item) => (
          <ListRow
            key={item.key}
            leading={<IconSquare icon={ICONS[item.kind]} color={tint(item.kind)} />}
            title={item.title}
            subtitle={item.subtitle}
            titleLines={2} // on a small phone the amount and the count must not be cut off
            subtitleLines={2}
            onPress={item.onPress}
            // Paying is the one filled button: money is always ink (rule 8)
            trailing={<Button title={item.action} size="sm" variant={item.kind === 'owe' ? 'primary' : 'soft'} onPress={item.onPress} accessibilityLabel={`${item.action}: ${item.title}`} />}
          />
        ))}
      </ListGroup>
    </View>
  );
}
