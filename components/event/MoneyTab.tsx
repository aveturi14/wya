import AskSheet, { AskPrefill } from '@/components/money/AskSheet';
import BillsTab from '@/components/receipts/BillsTab';
import Button from '@/components/ui/Button';
import { Space } from '@/constants/theme';
import { useTabBarOffset } from '@/hooks/useTabBarSpace';
import { Obligation } from '@/lib/pledges';
import { freshChannel } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import { ReactNode, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

/** The Money tab (the value and links stay "bills"): what's been asked for, live, and asking. */
export default function MoneyTab({ eventId, userId, canStart, obligations, onPaid, focusTick, leading }: {
  eventId: string;
  userId?: string;
  canStart: boolean;
  obligations: Obligation[];
  onPaid: () => void;
  focusTick: number;
  leading?: ReactNode; // phones: the back arrow, which "Ask for money" sits beside at the bottom
}) {
  const bottom = useTabBarOffset();
  const [ask, setAsk] = useState<AskPrefill | null>(null);
  // Bumped when someone ticks, confirms, adds or locks a bill on another phone (8.18)
  const [tick, setTick] = useState(0);
  const bump = () => setTick((n) => n + 1);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const filter = `event_id=eq.${eventId}`;
    const channel = freshChannel(`bills:${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipts', filter }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_claims', filter }, bump)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'receipt_claims' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipt_confirmations', filter }, bump)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [eventId]);

  const askButton = canStart && <Button title="Ask for money" icon="cash-outline" variant="soft" onPress={() => setAsk({})} style={leading ? { flex: 1 } : undefined} />;

  return (
    <>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: Space.lg, paddingTop: Space.md, paddingBottom: Space.xxxl, gap: Space.lg }}>
        <BillsTab
          eventId={eventId}
          myId={userId}
          obligations={obligations}
          onPaid={() => { onPaid(); bump(); }}
          version={tick + focusTick}
        />
        {!leading && askButton}
      </ScrollView>
      {!!leading && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingHorizontal: Space.lg, paddingTop: Space.sm, paddingBottom: bottom }}>
          {leading}
          {askButton}
        </View>
      )}
      <AskSheet eventId={eventId} visible={!!ask} prefill={ask ?? undefined} onClose={() => setAsk(null)} onDone={() => { onPaid(); bump(); }} />
    </>
  );
}
