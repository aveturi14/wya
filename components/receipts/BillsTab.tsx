import { ReceiptSummary } from '@/components/chat/ReceiptCard';
import CollectCard from '@/components/collect/CollectCard';
import { ConfirmPaymentSheet } from '@/components/dues/ConfirmPayments';
import AskPeople from '@/components/money/AskPeople';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import { Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { formatMoney, isAwaiting, isOpen, Obligation } from '@/lib/pledges';
import { friendlyError } from '@/lib/errors';
import { billMoney } from '@/lib/receipts';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

type BillRow = { id: string; payer_id: string; description: string; total_cents: number; status: string; created_at: string; split_id: string | null; updated_at: string };
type SplitRow = { id: string; payer_id: string; description: string; total_cents: number; status: string; created_at: string };

/**
 * The event's Money tab (E1, E2): one card per thing someone asked for (deposits, bills,
 * even splits) with its progress and your one action, then the ways to ask.
 */
export default function BillsTab({ eventId, myId, canStart, onScan, onAsk, starting, obligations, version, onPaid }: {
  eventId: string;
  myId: string | undefined;
  // The host, or someone going
  canStart: boolean;
  onScan: () => void;
  onAsk: () => void;
  starting: boolean;
  obligations: Obligation[];
  version: number;
  onPaid?: () => void; // a payment was checked, so reload the debts
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const [bills, setBills] = useState<BillRow[] | null>(null);
  const [splits, setSplits] = useState<SplitRow[]>([]);
  const [deposits, setDeposits] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<unknown>(null);
  // The payment being checked; kept while its sheet closes
  const [checking, setChecking] = useState<{ id: string; open: boolean } | null>(null);

  const load = useCallback(async () => {
    const [{ data: b, error: billsError }, { data: s, error: splitsError }, { data: d, error: depositsError }] = await Promise.all([
      supabase.from('receipts').select('id, payer_id, description, total_cents, status, created_at, split_id, updated_at')
        .eq('event_id', eventId).order('created_at', { ascending: false }),
      supabase.from('split_bills').select('id, payer_id, description, total_cents, status, created_at')
        .eq('event_id', eventId).order('created_at', { ascending: false }),
      supabase.from('collections').select('id').eq('event_id', eventId).order('created_at', { ascending: false }),
    ]);
    const failed = billsError ?? splitsError ?? depositsError;
    if (failed) { setLoadError(failed); setBills((x) => x ?? []); return; }
    setLoadError(null);
    setDeposits((d ?? []).map((x) => x.id));
    const rows = (b ?? []) as BillRow[];
    setBills(rows);
    // A locked bill is also a split underneath; show it once, as the bill
    const fromBills = new Set(rows.map((r) => r.split_id).filter(Boolean));
    setSplits(((s ?? []) as SplitRow[]).filter((x) => !fromBills.has(x.id)));
  }, [eventId]);
  useEffect(() => { load(); }, [load, version]);

  if (bills == null) return <View style={styles.loading}><ActivityIndicator color={theme.colors.textSecondary} /></View>;

  const empty = bills.length === 0 && splits.length === 0 && deposits.length === 0 && !loadError;
  return (
    <View style={styles.wrap}>
      {!!loadError && (
        <Card style={{ gap: Space.sm }}>
          <Text style={[theme.type.value, { color: theme.colors.dangerText }]}>Couldn't load the bills</Text>
          <Text style={theme.type.caption}>{friendlyError(loadError)}</Text>
          <Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={load} style={{ alignSelf: 'flex-start' }} />
        </Card>
      )}
      {empty && (
        <EmptyState icon="receipt-outline" title="No bills yet" body="Deposits and bills for this event show up here." />
      )}

      {deposits.map((id) => <CollectCard key={id} collectionId={id} version={version} detail />)}
      {bills.map((b) => (
        <ReceiptSummary
          key={b.id}
          myId={myId}
          version={version}
          bill={{
            receiptId: b.id, payerId: b.payer_id, description: b.description, totalCents: b.total_cents, createdAt: b.created_at,
            cancelled: b.status === 'cancelled', locked: b.status === 'locked',
          }}
        />
      ))}

      {splits.map((s) => {
        const mine = obligations.find((o) => o.kind === 'split' && o.split_id === s.id && o.role === 'guest');
        const owedToMe = obligations.filter((o) => o.kind === 'split' && o.split_id === s.id && o.role === 'host' && isOpen(o));
        const toConfirm = obligations.filter((o) => o.split_id === s.id && o.role === 'host' && isAwaiting(o)).length;
        // Whoever paid sees each person's share
        const shares = s.status === 'cancelled' ? [] : obligations.filter((o) => o.split_id === s.id && o.role === 'host' && (isOpen(o) || o.status === 'paid'));
        return (
          <Card key={s.id} style={styles.split}>
            <Text style={theme.type.caption}>Split evenly{s.status === 'cancelled' ? ' · cancelled' : ''}</Text>
            <Text style={theme.type.cardTitle}>{s.description} · {billMoney(s.total_cents)}</Text>
            {s.payer_id === myId ? (
              <Text style={theme.type.bodySecondary}>
                {owedToMe.length === 0 ? (toConfirm ? `${toConfirm} to confirm: check your bank.` : 'Everyone has settled up.') : `${owedToMe.length} still to pay you ${formatMoney(owedToMe.reduce((t, o) => t + o.amount_cents, 0))}`}
              </Text>
            ) : mine && isOpen(mine) && s.status !== 'cancelled' ? (
              <Button title={`Pay ${mine.other_name?.split(' ')[0] ?? 'them'} ${formatMoney(mine.amount_cents)}`} icon="cash-outline" onPress={() => router.push(`/pay/${mine.id}`)} />
            ) : mine ? (
              <Text style={theme.type.bodySecondary}>{isAwaiting(mine) ? 'Awaiting confirmation' : mine.status === 'paid' ? 'Your share is confirmed' : 'Nothing to pay'}</Text>
            ) : null}
            {s.payer_id === myId && shares.length > 0 && (
              <AskPeople
                what={s.description}
                onCheck={(p) => setChecking({ id: p.obligationId!, open: true })}
                people={shares.map((o) => ({
                  id: o.other_user_id, name: o.other_name, amountCents: o.amount_cents, obligationId: o.id,
                  state: isAwaiting(o) ? 'says_paid' : isOpen(o) ? 'owes' : 'paid',
                }))}
              />
            )}
          </Card>
        );
      })}

      {canStart && (
        <View style={styles.buttons}>
          <Button
            title={Platform.OS === 'web' ? 'Upload receipt' : 'Scan a receipt'}
            icon={Platform.OS === 'web' ? 'image-outline' : 'camera-outline'}
            variant="soft" style={styles.choice} loading={starting} onPress={onScan}
          />
          <Button title="Ask for money" icon="cash-outline" variant="soft" style={styles.choice} onPress={onAsk} />
        </View>
      )}
      <ConfirmPaymentSheet
        obligation={obligations.find((o) => o.id === checking?.id) ?? null}
        visible={!!checking?.open}
        onClose={() => setChecking((c) => c && { ...c, open: false })}
        onConfirmed={onPaid}
        onDisputed={onPaid}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: Space.lg },
  loading: { paddingVertical: Space.xxl, alignItems: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, alignItems: 'center' },
  choice: { flexGrow: 1, flexBasis: 160 },
  split: { gap: Space.xs },
}));
