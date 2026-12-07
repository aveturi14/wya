import { WithTopBar } from '@/components/nav/AppTabBar';
import PayIdCard from '@/components/collect/PayIdCard';
import PayCard from '@/components/pledges/PayCard';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import IconButton from '@/components/ui/IconButton';
import TabScreen from '@/components/ui/TabScreen';
import { Space } from '@/constants/theme';
import { useObligations } from '@/hooks/useObligations';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTheme } from '@/hooks/useTheme';
import { formatMoney } from '@/lib/pledges';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * https://wya.expo.app/pay/<debt id>: one place to pay someone back, linked from
 * bills, Needs you and Activity. Needs sign-in as the person who owes (logged-out
 * visitors sign in and come back here). Every debt is paid by PayID, straight to
 * the person owed, and counts once they confirm it.
 */
export default function PayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const router = useRouter();
  const { obligations, loaded, reload } = useObligations();
  const debt = obligations.find((o) => o.id === id && o.role === 'guest');
  const who = debt?.other_name?.split(' ')[0] ?? 'them';
  usePageTitle(debt ? `Pay ${who} ${formatMoney(debt.amount_cents)}` : 'Pay');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  let body;
  if (!loaded) {
    body = <View style={{ paddingVertical: Space.xxxl, alignItems: 'center' }}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></View>;
  } else if (!debt) {
    body = (
      <EmptyState
        icon="cash-outline"
        title="Nothing to pay here"
        body="This link isn't for you, or it's already been dealt with."
        action={<Button title="Go home" onPress={() => router.replace('/(tabs)/home')} />}
      />
    );
  } else if (debt.status === 'paid') {
    // Says paid and confirmed are different things (rule 3): only "confirmed" means it arrived
    body = debt.refunded_at
      ? <EmptyState icon="return-down-back-outline" title="Refunded" body={`${who} sent your ${formatMoney(debt.amount_cents)} back.`} />
      : debt.confirmed_at || debt.paid_via === 'wallet'
        ? <EmptyState icon="checkmark-circle-outline" title="Confirmed" body={`${who} got your ${formatMoney(debt.amount_cents)} for ${debt.description ?? debt.event_title}.`} />
        : <EmptyState icon="time-outline" title={`Waiting for ${who}`} body={`You told ${who} you've paid ${formatMoney(debt.amount_cents)}. It counts once ${who} confirms it arrived.`} />;
  } else if (debt.status === 'waived') {
    body = <EmptyState icon="heart-outline" title="Nothing owed" body={`${who} let you off ${formatMoney(debt.amount_cents)}.`} />;
  } else if (debt.kind === 'collect') {
    body = <PayIdCard obligation={debt} onChange={reload} />;
  } else {
    body = <PayCard obligation={debt} onChange={reload} />;
  }

  const page = (
    <TabScreen withTabBar={false} contentContainerStyle={{ paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg }}>
      <View style={{ alignSelf: 'flex-start' }}><IconButton icon="chevron-back" label="Back" onPress={goBack} /></View>
      {debt && (
        <View style={{ gap: Space.xs }}>
          <Text style={theme.type.label}>{debt.kind === 'split' ? 'Split' : debt.kind === 'collect' ? 'Collection' : 'Pledge'} · {debt.kind === 'collect' ? debt.description ?? debt.event_title : debt.event_title}</Text>
          <Text style={theme.type.caption}>Paid by PayID from your bank, straight to {who}. wya never holds the money.</Text>
        </View>
      )}
      {body}
      {debt?.collection_id
        ? <Button title="See the collection" variant="ghost" onPress={() => router.push(`/collect/${debt.collection_id}`)} style={{ alignSelf: 'flex-start' }} />
        : debt && <Button title="Open the event" variant="ghost" onPress={() => router.push(`/event/${debt.event_id}`)} style={{ alignSelf: 'flex-start' }} />}
    </TabScreen>
  );

  // Desktop keeps the rail, like event pages and Activity
  return <WithTopBar>{page}</WithTopBar>;
}
