import { Avatar } from '@/components/ui/Avatar';
import { otherName, reasonLine, shortDay } from '@/components/dues/payText';
import SettledCheck from '@/components/dues/SettledCheck';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Money from '@/components/ui/Money';
import Sheet from '@/components/ui/Sheet';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useObligations } from '@/hooks/useObligations';
import { useLargeText } from '@/hooks/useLargeText';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { Obligation } from '@/lib/pledges';
import { billMoney } from '@/lib/receipts';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Text, View } from 'react-native';

/** A payment someone says they've made to you, which only you can confirm. Collections confirm on their own page. */
export const isWaitingForMe = (o: Obligation) =>
  o.role === 'host' && o.kind !== 'collect' && o.status === 'paid' && o.paid_via !== 'wallet' && !o.confirmed_at;

/**
 * "Gus says they paid $15.00" (M4): one row per reported payment; tapping it opens the
 * "Did Gus pay you?" sheet. Only the person owed sees this, and only they can answer:
 * "Yes, it's in" settles it (M13: a drawn check and a success haptic, no confetti) and
 * "Not yet" tells the payer and leaves the debt open. Collections do this on their own page.
 */
export default function ConfirmPayments({ eventId, onChange }: { eventId?: string; onChange?: () => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const large = useLargeText();
  const { obligations, reload } = useObligations();
  const [selected, setSelected] = useState<Obligation | null>(null);
  const [open, setOpen] = useState(false);
  // Rows settled in this visit stay put with their check, instead of vanishing
  const [settled, setSettled] = useState<Obligation[]>([]);
  const waiting = obligations.filter((o) =>
    isWaitingForMe(o) && (!eventId || o.event_id === eventId) && !settled.some((payment) => payment.id === o.id));
  const selectedReport = waiting.find((o) => o.id === selected?.id && o.paid_at === selected?.paid_at);
  const shownSettled = settled.filter((o) => !eventId || o.event_id === eventId);

  if (waiting.length === 0 && shownSettled.length === 0 && !selected) return null;
  return (
    <>
      {(waiting.length > 0 || shownSettled.length > 0) && (
        <View style={{ gap: Space.sm }}>
          <Text style={theme.type.label} accessibilityRole="header">Needs you</Text>
          {waiting.map((o) => (
            <Card key={o.id} onPress={() => { setSelected(o); setOpen(true); }} padded={false} accessibilityLabel={`${otherName(o)} says they paid ${billMoney(o.amount_cents)}. Check your bank`}>
              <View style={styles.row}>
                <View style={styles.icon}><Ionicons name="checkmark" size={16} color={theme.colors.successText} /></View>
                <View style={styles.text}>
                  <Text style={theme.type.value} numberOfLines={large ? undefined : 2}>{otherName(o)} says they paid {billMoney(o.amount_cents)}</Text>
                  <Text style={theme.type.caption} numberOfLines={large ? undefined : 2}>{reasonLine(o)}</Text>
                  {large && <View style={[styles.check, styles.under]}><Text style={theme.type.caption}>Check</Text></View>}
                </View>
                {!large && <View style={styles.check}><Text style={theme.type.caption}>Check</Text></View>}
              </View>
            </Card>
          ))}
          {shownSettled.map((o) => (
            <Card key={o.id} padded={false}>
              <View style={styles.row}>
                <SettledCheck size={32} />
                <View style={styles.text}>
                  <Text style={theme.type.value} numberOfLines={large ? undefined : 2}>{otherName(o)}'s {billMoney(o.amount_cents)} is settled</Text>
                  <Text style={theme.type.caption} numberOfLines={large ? undefined : 2}>{reasonLine(o)}</Text>
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}
      <ConfirmPaymentSheet
        obligation={selectedReport ?? selected}
        visible={open && !!selectedReport}
        onClose={() => setOpen(false)}
        onConfirmed={(o) => { setSettled((s) => [...s, o]); reload(); onChange?.(); }}
        onDisputed={() => { reload(); onChange?.(); }}
      />
    </>
  );
}

/**
 * The "Did Gus pay you?" sheet on its own, so the Money tab can open it from its own rows.
 * Keep the last obligation passed in while the sheet closes, so its words don't vanish mid-slide.
 */
export function ConfirmPaymentSheet({ obligation, visible, onClose, onConfirmed, onDisputed }: {
  obligation: Obligation | null;
  visible: boolean;
  onClose: () => void;
  onConfirmed?: (o: Obligation) => void;
  onDisputed?: (o: Obligation) => void;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [busy, setBusy] = useState<'confirm_received' | 'dispute_payment' | null>(null);
  if (!obligation || !isWaitingForMe(obligation)) return null;
  const o = obligation;
  const who = otherName(o);
  const day = shortDay(o.paid_at);

  const answer = async (fn: 'confirm_received' | 'dispute_payment') => {
    if (!visible || busy) return;
    setBusy(fn);
    const { error } = await supabase.rpc(fn, { p_obligation_id: o.id });
    setBusy(null);
    if (error) { showAlert("Couldn't save that", friendlyError(error)); return; }
    onClose();
    if (fn === 'confirm_received') { haptics.success(); onConfirmed?.(o); } else onDisputed?.(o);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        <View style={styles.title}>
          <Avatar name={obligation.other_name} seed={obligation.other_user_id} size={40} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={theme.type.heading} accessibilityRole="header">Did {who} pay you?</Text>
            <Text style={theme.type.caption}>{who} says they paid{day ? ` on ${day}` : ''}</Text>
          </View>
        </View>
      }
      footer={
        <>
          <View style={styles.buttons}>
            <Button title="Not yet" variant="soft" disabled={busy !== null} loading={busy === 'dispute_payment'} onPress={() => answer('dispute_payment')} style={{ flex: 1 }} />
            <Button title="Yes, it's in" loading={busy === 'confirm_received'} disabled={busy !== null} onPress={() => answer('confirm_received')} style={{ flex: 1.4 }} />
          </View>
          <Text style={[theme.type.caption, { textAlign: 'center' }]}>"Not yet" tells {who}, and the debt stays open.</Text>
        </>
      }
    >
      <Card tone="alt" raised={false} style={{ gap: Space.xs }}>
        <View style={styles.amountRow}>
          <Text style={[theme.type.value, { flex: 1 }]}>{reasonLine(obligation)}</Text>
          <Money value={billMoney(obligation.amount_cents)} />
        </View>
        <Text style={[theme.type.caption, { fontFamily: Fonts.mono }]}>Reference {obligation.reference}</Text>
      </Card>
      <Text style={theme.type.bodySecondary}>Check your bank for {billMoney(obligation.amount_cents)} from {who} before you confirm.</Text>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.md },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.surfaceAlt },
  text: { flex: 1, gap: 2 },
  under: { alignSelf: 'flex-start', marginTop: Space.sm },
  check: { paddingHorizontal: Space.md, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: t.colors.surfaceAlt, minHeight: 32, justifyContent: 'center' },
  title: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  buttons: { flexDirection: 'row', gap: Space.sm },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
}));
