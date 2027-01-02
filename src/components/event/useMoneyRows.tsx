import CollectCard from '@/components/collect/CollectCard';
import Button from '@/components/ui/Button';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { Space } from '@/constants/theme';
import { showAlert } from '@/lib/alert';
import { Collection, collectAction, firstName, formatDeadline, shareLine, useCollection } from '@/lib/collections';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { formatMoney, isAwaiting, isOpen, Obligation } from '@/lib/pledges';
import { useRouter } from 'expo-router';
import { ReactElement, useState } from 'react';
import { View } from 'react-native';

/** The one line under Money on a phone: what is owed on this event, always in words. */
export function moneyLine(obligations: Obligation[], eventId: string) {
  const here = obligations.filter((o) => o.event_id === eventId && o.kind !== 'pledge');
  const pick = (role: Obligation['role'], test: (o: Obligation) => boolean) => here.filter((o) => o.role === role && test(o));
  const people = (list: Obligation[]) => new Set(list.map((o) => o.other_user_id)).size;
  const total = (list: Obligation[]) => formatMoney(list.reduce((sum, o) => sum + o.amount_cents, 0));
  const owe = pick('guest', isOpen);
  const confirm = pick('host', isAwaiting);
  const owed = pick('host', isOpen);
  const waiting = pick('guest', isAwaiting);
  return [
    owe.length && (people(owe) === 1 ? `You owe ${firstName(owe[0].other_name)} ${total(owe)}` : `You owe ${people(owe)} people ${total(owe)}`),
    confirm.length && `${confirm.length} payment${confirm.length === 1 ? '' : 's'} to confirm`,
    owed.length && (people(owed) === 1 ? `${firstName(owed[0].other_name)} owes you ${total(owed)}` : `${people(owed)} people owe you ${total(owed)}`),
    waiting.length && (people(waiting) === 1 ? `Waiting for ${firstName(waiting[0].other_name)} to confirm` : `Waiting for ${people(waiting)} people to confirm`),
  ].filter(Boolean).join(' · ') || 'Nothing owed';
}

/**
 * A collection on the event (B4): your share as a plain row with an ink Pay button, never a
 * second RSVP. Its organiser keeps its card (progress and confirming). Shares of bills are
 * summed into the Money row instead (#394).
 */
export function useMoneyRows({ collection, version }: {
  collection: { id: string; status: string } | null;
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
    const amount = formatMoney(current.per_person_cents);
    const owes = !!current.my_obligation_id && (current.my_state === 'in' || current.my_state === 'disputed');
    const state = current.my_state ? shareLine(current) : current.status === 'expired' ? "Didn't fill up" : null;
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

  // Shown under "You can't make it": getting money back is a separate step, with the organiser
  const paid = current && (current.my_state === 'says_paid' || current.my_state === 'confirmed') ? (
    <ListGroup>
      <ListRow
        icon="wallet-outline"
        title={`You paid ${firstName(current.organiser_name)} ${formatMoney(current.per_person_cents)}`}
        titleLines={2}
        subtitle={`${current.title}. Saying you can't go doesn't ask for it back.`}
        subtitleLines={3}
        onPress={() => router.push(`/collect/${current.id}`)}
        chevron
      />
    </ListGroup>
  ) : null;

  return { rows, card, paid };
}
