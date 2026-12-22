import CollectCard from '@/components/collect/CollectCard';
import Button from '@/components/ui/Button';
import ListRow from '@/components/ui/ListRow';
import { Space } from '@/constants/theme';
import { showAlert } from '@/lib/alert';
import { Collection, collectAction, firstName, formatDeadline, useCollection } from '@/lib/collections';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { formatMoney, isAwaiting, isOpen, Obligation } from '@/lib/pledges';
import { useRouter } from 'expo-router';
import { ReactElement, useState } from 'react';
import { View } from 'react-native';

/**
 * Money on the event (B4): what you owe here as plain rows with an ink Pay button, never a
 * second RSVP. The organiser of a collection keeps its card (progress and confirming).
 */
export function useMoneyRows({ eventId, collection, obligations, version }: {
  eventId: string;
  collection: { id: string; status: string } | null;
  obligations: Obligation[];
  version: number;
}) {
  const router = useRouter();
  const live = collection && collection.status !== 'cancelled' ? collection.id : undefined;
  const { collection: c, error, reload } = useCollection(live, version);
  const [busy, setBusy] = useState(false);

  // Paying is what joins a collection
  const join = async (it: Collection) => {
    setBusy(true);
    try {
      const obligationId = await collectAction('join_collection', { p_id: it.id }) as string;
      haptics.success();
      reload();
      router.push(`/pay/${obligationId}`);
    } catch (e) {
      showAlert("Couldn't join", friendlyError(e));
    }
    setBusy(false);
  };

  const pay = (amount: number, onPress: () => void, loading?: boolean) =>
    <Button title={`Pay ${formatMoney(amount)}`} size="sm" loading={loading} onPress={onPress} />;

  const rows: ReactElement[] = [];
  // The organiser, or a failed load (the card says what went wrong)
  const card = live && (error || c?.is_organiser) ? <CollectCard key={live} collectionId={live} version={version} /> : null;

  const current = live && c && c.id === live && !c.is_organiser ? c : null;
  if (current) {
    const org = firstName(current.organiser_name);
    const amount = formatMoney(current.per_person_cents);
    const owes = !!current.my_obligation_id && (current.my_state === 'in' || current.my_state === 'disputed');
    const state = current.my_state ? {
      in: null,
      disputed: `${org} hasn't received your ${amount}`,
      says_paid: `You've paid. ${org} hasn't confirmed it yet`,
      confirmed: `${org} got your ${amount}`,
      refund_requested: `${org} will refund your ${amount}`,
      refunded: `${org} refunded your ${amount}`,
    }[current.my_state] : current.status === 'expired' ? "Didn't fill up" : null;
    const line = state ?? `${amount} each${current.status === 'open' ? ` · by ${formatDeadline(current.deadline)}` : ''}`;
    const action = owes ? pay(current.per_person_cents, () => router.push(`/pay/${current.my_obligation_id}`))
      : current.can_join ? pay(current.per_person_cents, () => join(current), busy) : null;
    rows.push(
      // Pay sits beside the row, not inside it: a button within a button can't be reached by screen readers
      <View key="collection" style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <ListRow
            title={current.title}
            titleLines={2}
            subtitle={line}
            subtitleLines={2}
            onPress={() => router.push(`/collect/${current.id}`)}
            accessibilityLabel={`${current.title}. ${line}. Open`}
          />
        </View>
        {action && <View style={{ paddingRight: Space.md + 2 }}>{action}</View>}
      </View>,
    );
  }

  // Shares of bills and earlier collections on this event (the collection above already has its row)
  for (const o of obligations) {
    if (o.event_id !== eventId || o.role !== 'guest' || o.kind === 'pledge' || (live && o.collection_id === live)) continue;
    if (!isOpen(o) && !isAwaiting(o)) continue;
    const who = firstName(o.other_name);
    rows.push(
      <ListRow
        key={o.id}
        title={o.description ?? 'Your share'}
        titleLines={2}
        subtitle={isAwaiting(o) ? `You've paid. ${who} hasn't confirmed it yet` : `You owe ${who} ${formatMoney(o.amount_cents)}`}
        subtitleLines={2}
        trailing={isAwaiting(o) ? undefined : pay(o.amount_cents, () => router.push(`/pay/${o.id}`))}
      />,
    );
  }

  return { rows, card };
}
