import { shortDay } from '@/components/dues/payText';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Money from '@/components/ui/Money';
import Sheet from '@/components/ui/Sheet';
import { Fonts, Space } from '@/constants/theme';
import { useObligations } from '@/hooks/useObligations';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Collection, CollectPerson, firstName } from '@/lib/collections';
import { billMoney } from '@/lib/receipts';
import { useState } from 'react';
import { Text, View } from 'react-native';

export type RefundAnswer = 'mark_refunded' | 'refuse_refund' | 'dispute_payment';

/**
 * "Gus asked for $60.00 back" (#98): the organiser says they've sent it, or says no. A payment they
 * never confirmed can also be "Not received". The same shape as "Did Gus pay you?". Open while there's a person.
 */
export default function AnswerRefundSheet({ person, collection: c, busy, onAnswer, onClose }: {
  person: CollectPerson | null;
  collection: Collection;
  busy: RefundAnswer | null;
  onAnswer: (answer: RefundAnswer, person: CollectPerson) => void;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const { obligations } = useObligations();
  // Keep the last person while the sheet closes, so its words don't vanish mid-slide
  const [last, setLast] = useState(person);
  if (person && person !== last) setLast(person);
  const p = person ?? last;
  if (!p) return null;

  const who = firstName(p.name);
  const amount = billMoney(p.amount_cents);
  const unsure = !p.confirmed_at;
  const day = shortDay(unsure ? p.paid_at : p.confirmed_at);
  const on = day ? ` on ${day}` : '';
  const reference = obligations.find((o) => o.id === p.obligation_id)?.reference;
  const button = (answer: RefundAnswer) => ({ loading: busy === answer, disabled: busy !== null, onPress: () => onAnswer(answer, p) });

  return (
    <Sheet
      visible={!!person}
      onClose={onClose}
      centeredOnWide
      title={
        <View style={styles.title}>
          <Avatar name={p.name} url={p.avatar_url} seed={p.user_id} size={40} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={theme.type.heading} accessibilityRole="header">{who} asked for {amount} back</Text>
            <Text style={theme.type.caption}>
              {unsure ? `${who} says they paid${on}. You haven't confirmed it.` : `You confirmed it arrived${on}.`}
            </Text>
          </View>
        </View>
      }
      footer={
        <>
          <View style={styles.buttons}>
            <Button title="No refund" variant="soft" style={{ flex: 1 }} {...button('refuse_refund')} />
            <Button title="I've sent it back" style={{ flex: 1.4 }} {...button('mark_refunded')} />
          </View>
          {unsure && <Button title="Not received" variant="soft" {...button('dispute_payment')} />}
          <Text style={[theme.type.caption, { textAlign: 'center' }]}>wya doesn't move money. Questions go between you and {who}.</Text>
        </>
      }
    >
      <Card tone="alt" raised={false} style={{ gap: Space.xs }}>
        <View style={styles.amountRow}>
          <Text style={[theme.type.value, { flex: 1 }]}>{c.standalone ? c.title : `${c.title} · ${c.event_title}`}</Text>
          <Money value={amount} />
        </View>
        {!!reference && <Text style={[theme.type.caption, { fontFamily: Fonts.mono }]}>Reference {reference}</Text>}
      </Card>
      <Text style={theme.type.bodySecondary}>
        {unsure
          ? `Check your bank. If the ${amount} isn't there, tap Not received. If it is, send it back or say no refund.`
          : "Sending it back? Do that from your bank first, then tap I've sent it back."}
      </Text>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  title: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  buttons: { flexDirection: 'row', gap: Space.sm },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
}));
