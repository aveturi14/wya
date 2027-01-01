import { otherName, reasonLine } from '@/components/dues/payText';
import SettledCheck from '@/components/dues/SettledCheck';
import Card from '@/components/ui/Card';
import Money from '@/components/ui/Money';
import { Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { formatMoney, Obligation } from '@/lib/pledges';
import { billMoney } from '@/lib/receipts';
import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { Text, View } from 'react-native';

/**
 * Where a debt stands once there's nothing left to pay (the payer's side of M3/M13):
 * settled (the person owed confirmed it: a drawn check, no confetti), waiting for them,
 * refunded, asked for back, or let off. Money stays plain, so no event colour.
 */
export default function PayStatus({ obligation, refundDue = false }: {
  obligation: Obligation;
  refundDue?: boolean; // the collection was cancelled or missed its deadline, so nobody had to ask
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const who = otherName(obligation);
  const amount = billMoney(obligation.amount_cents);
  const short = formatMoney(obligation.amount_cents);

  let title: string;
  let body: string;
  let mark: ReactNode;
  if (obligation.status === 'waived') {
    title = 'Nothing owed';
    body = `${who} let you off ${amount}.`;
    mark = <Glyph name="heart-outline" />;
  } else if (obligation.refunded_at) {
    title = 'Refunded';
    body = `${who} sent your ${amount} back.`;
    mark = <Glyph name="return-down-back-outline" />;
  } else if (obligation.refund_refused_at) {
    title = 'No refund';
    body = `${who} said no. Your ${short} stays with ${who}. Questions? Talk to ${who}.`;
    mark = <Glyph name="information-circle-outline" />; // not the refund arrow: nothing is coming back
  } else if (obligation.refund_requested_at) {
    title = refundDue ? 'Refund due' : 'Refund asked';
    body = refundDue ? `${who} sends it back, not wya. Talk to ${who}.` : `You asked ${who} to send it back. wya doesn't hold it, so talk to ${who}.`;
    mark = <Glyph name="return-down-back-outline" />;
  } else if (obligation.confirmed_at || obligation.paid_via === 'wallet') {
    title = 'Settled';
    body = `${who} confirmed it arrived.`;
    mark = <SettledCheck size={48} />;
  } else {
    title = `Waiting for ${who}`;
    body = `You told ${who} you've paid. It counts once ${who} confirms it arrived.`;
    mark = <Glyph name="time-outline" />;
  }

  return (
    <Card style={styles.card}>
      {mark}
      <Text style={[theme.type.heading, styles.centre]} accessibilityRole="header">{title}</Text>
      <Money value={amount} size={32} />
      <Text style={[theme.type.bodySecondary, styles.centre]}>{reasonLine(obligation)}</Text>
      <Text style={[theme.type.caption, styles.centre]}>{body}</Text>
    </Card>
  );
}

function Glyph({ name }: { name: keyof typeof Ionicons.glyphMap }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return <View style={styles.glyph}><Ionicons name={name} size={24} color={theme.colors.textSecondary} /></View>;
}

const useStyles = makeStyles((t) => ({
  card: { alignItems: 'center', gap: Space.sm, paddingVertical: Space.xl },
  centre: { textAlign: 'center' },
  glyph: { width: 48, height: 48, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surfaceAlt },
}));
