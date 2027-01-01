import { ConfirmPaymentSheet } from '@/components/dues/ConfirmPayments';
import SettledCheck from '@/components/dues/SettledCheck';
import Card from '@/components/ui/Card';
import { Radius, Space } from '@/constants/theme';
import { useObligations } from '@/hooks/useObligations';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { MyCollection, refundAskLine } from '@/lib/collections';
import { billMoney, firstName } from '@/lib/receipts';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Need, reasonOf } from './people';

/**
 * Needs you on Money (M1): pay what you owe, check a payment someone says they made
 * (only the person paid can confirm, rule 9), answer a refund someone asked for, or tick your items on a bill being split.
 * Pay is the one filled ink button; Check, Answer and Tick are quiet pills.
 */
export default function MoneyNeeds({ needs, asks = [], onChange }: {
  needs: Need[];
  asks?: MyCollection[]; // collections where someone asked for their money back
  onChange?: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const large = useLargeText();
  const { obligations, reload } = useObligations();
  const [checking, setChecking] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // M13: a payment confirmed in this visit stays put as settled, with its check, instead of vanishing
  const [settled, setSettled] = useState<Need['due'][]>([]);
  const shown = needs.filter((n) => !settled.some((d) => d.key === n.due.key));
  if (shown.length === 0 && settled.length === 0 && asks.length === 0) return null;

  const act = ({ due, kind }: Need) => {
    if (kind === 'pay') router.push(`/pay/${due.obligation_id}`);
    else if (kind === 'tick') router.push(`/receipt/${due.receipt_id}`);
    // Collections confirm on their own page, with the rest of the collection
    else if (due.collection_id) router.push(`/collect/${due.collection_id}`);
    else { setChecking(due.obligation_id ?? null); setOpen(true); }
  };

  return (
    <View style={{ gap: Space.sm }}>
      <Text style={theme.type.label} accessibilityRole="header">Needs you</Text>
      {asks.map((c) => (
        <Row key={c.id} icon="return-down-back-outline" title={refundAskLine(c)} sub={c.title} action="Answer" onPress={() => router.push(`/collect/${c.id}?answer=1`)} />
      ))}
      {shown.map((n) => <NeedRow key={n.due.key} need={n} onPress={() => act(n)} />)}
      {settled.map((d) => (
        <Card key={d.key} padded={false}>
          <View style={styles.row}>
            <SettledCheck size={32} />
            <View style={styles.text}>
              <Text style={theme.type.value} numberOfLines={large ? undefined : 2}>{firstName(d.other_name, 'Someone')}'s {billMoney(d.amount_cents)} is settled</Text>
              <Text style={theme.type.caption} numberOfLines={large ? undefined : 2}>{reasonOf(d)}</Text>
            </View>
          </View>
        </Card>
      ))}
      <ConfirmPaymentSheet
        obligation={obligations.find((o) => o.id === checking) ?? null}
        visible={open}
        onClose={() => setOpen(false)}
        onConfirmed={() => {
          const done = needs.find((n) => n.due.obligation_id === checking)?.due;
          if (done) setSettled((list) => [...list, done]);
          reload(); onChange?.();
        }}
        onDisputed={() => { reload(); onChange?.(); }}
      />
    </View>
  );
}

function NeedRow({ need: { due, kind }, onPress }: { need: Need; onPress: () => void }) {
  const { theme } = useTheme();
  const who = firstName(due.other_name, 'Someone');
  const amt = billMoney(due.amount_cents);
  const sub = reasonOf(due);
  if (kind === 'pay') return <Row title={`Pay ${who} ${amt}`} sub={sub} action="Pay" onPress={onPress} />;
  if (kind === 'check') return <Row icon="checkmark" color={theme.colors.successText} title={`${who} says they paid ${amt}`} sub={sub} action="Check" onPress={onPress} />;
  return <Row icon="receipt-outline" title="What did you have?" sub={`${sub} · ${who} paid`} action="Tick" onPress={onPress} />;
}

/** One job: what it is, what it's for, and its pill. No icon is money you owe: a dollar sign, and the filled pill. */
function Row({ icon, color, title, sub, action, onPress }: {
  icon?: keyof typeof Ionicons.glyphMap; color?: string; title: string; sub: string; action: string; onPress: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const large = useLargeText();
  const pill = (
    <View style={[styles.pill, !icon && styles.ink, large && styles.under]}>
      <Text style={[theme.type.value, styles.pillText, !icon && { color: theme.colors.onPrimary }]}>{action}</Text>
    </View>
  );
  return (
    <Card onPress={onPress} padded={false} accessibilityLabel={`${title}. ${sub}. ${action}`}>
      <View style={styles.row}>
        <View style={styles.icon}>
          {icon
            ? <Ionicons name={icon} size={16} color={color ?? theme.colors.textSecondary} />
            : <Text allowFontScaling={false} style={[theme.type.value, { color: theme.colors.warningText }]}>$</Text>}
        </View>
        <View style={styles.text}>
          <Text style={theme.type.value} numberOfLines={large ? undefined : 2}>{title}</Text>
          <Text style={theme.type.caption} numberOfLines={large ? undefined : 2}>{sub}</Text>
          {large && pill}
        </View>
        {!large && pill}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.md },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surfaceAlt },
  text: { flex: 1, gap: 2 },
  under: { alignSelf: 'flex-start', marginTop: Space.sm },
  pill: { paddingHorizontal: Space.md, minHeight: 32, justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: t.colors.surfaceAlt },
  ink: { backgroundColor: t.colors.primary },
  pillText: { fontSize: 13 },
}));
