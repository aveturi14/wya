import { shareReminder } from '@/components/money/PersonView';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import { Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { webUrl } from '@/lib/links';
import { billMoney, firstName } from '@/lib/receipts';
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

export type AskPerson = {
  id: string;
  name: string | null;
  avatarUrl?: string | null;
  state: 'paid' | 'says_paid' | 'owes';
  amountCents: number;
  obligationId?: string | null;
};

/** Where each person stands on something you asked for (E2): paid, says they paid (Check), or not yet (Remind). */
export default function AskPeople({ people, what, onCheck }: { people: AskPerson[]; what: string; onCheck: (p: AskPerson) => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <View>
      {people.map((p) => {
        const who = firstName(p.name, 'Someone');
        const line = p.state === 'paid' ? `${who} paid` : p.state === 'says_paid' ? `${who} says they paid` : `${who} · not yet`;
        return (
          <View key={p.id} style={styles.row}>
            <Avatar name={p.name} url={p.avatarUrl} seed={p.id} size={28} />
            <Text style={[theme.type.value, { flex: 1 }]} numberOfLines={2}>{line}</Text>
            {p.state === 'paid' && <Ionicons name="checkmark" size={18} color={theme.colors.successText} accessibilityElementsHidden />}
            {p.state === 'says_paid' && <Button title="Check" size="sm" accessibilityLabel={`Check ${who}'s payment`} onPress={() => onCheck(p)} />}
            {p.state === 'owes' && (
              <Button title="Remind" size="sm" variant="soft" accessibilityLabel={`Remind ${who}`}
                onPress={() => shareReminder(
                  `Hi ${who}, a quick reminder from wya:\n${billMoney(p.amountCents)} for ${what}${p.obligationId ? `: ${webUrl(`pay/${p.obligationId}`)}` : ''}`, who)} />
            )}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 44, borderTopWidth: 1, borderTopColor: t.colors.border },
}));
