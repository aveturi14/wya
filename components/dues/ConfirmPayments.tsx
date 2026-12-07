import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { Space } from '@/constants/theme';
import { useObligations } from '@/hooks/useObligations';
import { useTheme } from '@/hooks/useTheme';
import { confirmAction, showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { formatMoney } from '@/lib/pledges';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';
import { Text, View } from 'react-native';

/**
 * "Gary says they paid you $30": only the person owed can confirm it or say it didn't arrive.
 * Collections do this on their own page.
 */
export default function ConfirmPayments({ eventId, onChange }: { eventId?: string; onChange?: () => void }) {
  const { theme } = useTheme();
  const { obligations, reload } = useObligations();
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = obligations.filter((o) => o.role === 'host' && o.kind !== 'collect' && o.status === 'paid'
    && o.paid_via !== 'wallet' && !o.confirmed_at && (!eventId || o.event_id === eventId));

  const call = async (fn: 'confirm_received' | 'dispute_payment', id: string) => {
    setBusy(id);
    const { error } = await supabase.rpc(fn, { p_obligation_id: id });
    setBusy(null);
    if (error) { showAlert("Couldn't save that", friendlyError(error)); return; }
    reload();
    onChange?.();
  };

  if (waiting.length === 0) return null;
  return (
    <View style={{ gap: Space.sm }}>
      <Text style={theme.type.label}>Check your bank</Text>
      {waiting.map((o) => {
        const who = o.other_name?.split(' ')[0] ?? 'Someone';
        return (
          <Card key={o.id} style={{ gap: Space.sm }}>
            <Text style={theme.type.value}>{who} says they paid you {formatMoney(o.amount_cents)}</Text>
            <Text style={theme.type.caption}>{o.description ?? o.event_title} · reference {o.reference}</Text>
            <View style={{ flexDirection: 'row', gap: Space.sm, flexWrap: 'wrap' }}>
              <Button title="Got it" size="sm" loading={busy === o.id} onPress={() => call('confirm_received', o.id)} />
              <Button title="Not received" size="sm" variant="soft" disabled={busy === o.id}
                onPress={async () => { if (await confirmAction('Not received?', `${who} will owe this again.`, 'Not received', true)) call('dispute_payment', o.id); }} />
            </View>
          </Card>
        );
      })}
    </View>
  );
}
