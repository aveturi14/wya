import { WithTopBar } from '@/components/nav/AppTabBar';
import PayIdCard from '@/components/collect/PayIdCard';
import PayCard from '@/components/dues/PayCard';
import PayStatus from '@/components/dues/PayStatus';
import { otherName } from '@/components/dues/payText';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import IconButton from '@/components/ui/IconButton';
import TabScreen from '@/components/ui/TabScreen';
import { Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { useObligations } from '@/hooks/useObligations';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { fellThrough, useCollection } from '@/lib/collections';
import { moneyTerms } from '@/lib/moneyTerms';
import { billMoney, firstName } from '@/lib/receipts';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * https://wya.expo.app/pay/<debt id>: one place to pay someone back (M3), linked from
 * bills, Needs you and Activity. Needs sign-in as the person who owes (logged-out
 * visitors sign in and come back here). Every debt is paid by PayID, straight to
 * the person owed, and counts once they confirm it: this page can only report a payment.
 */
export default function PayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const styles = useStyles();
  const { isWide } = useLayout();
  const router = useRouter();
  const { obligations, loaded, error, reload } = useObligations();
  const debt = obligations.find((o) => o.id === id && o.role === 'guest');
  // Asked for, or due back after a cancel or a missed deadline: only the collection knows which
  const askedBack = !!debt?.refund_requested_at && !debt.refunded_at && !debt.refund_refused_at;
  const refund = useCollection(askedBack ? debt.collection_id ?? undefined : undefined);
  const who = debt ? otherName(debt) : 'them';
  usePageTitle(debt ? `Pay ${who} ${billMoney(debt.amount_cents)}` : 'Pay');
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  const payable = debt && (debt.status === 'owed' || debt.status === 'disputed' || debt.status === 'excuse_pending');
  let body;
  if (error || (askedBack && !refund.collection && refund.error)) {
    body = <EmptyState icon="cloud-offline-outline" title="Couldn't load this payment" body="Check your connection and try again." action={<Button title="Try again" onPress={() => { reload(); refund.reload(); }} />} />;
  } else if (!loaded || (askedBack && !refund.collection)) {
    body = <View style={styles.loading}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></View>;
  } else if (!debt) {
    body = (
      <EmptyState
        icon="cash-outline"
        title="Nothing to pay here"
        body="This link isn't for you, or it's already been dealt with."
        action={<Button title="Go home" onPress={() => router.replace('/(tabs)/home')} />}
      />
    );
  } else if (!payable) {
    body = <PayStatus obligation={debt} refundDue={!!refund.collection && fellThrough(refund.collection.status)} />;
  } else if (debt.kind === 'collect') {
    body = <PayIdCard key={debt.id} obligation={debt} onChange={reload} />;
  } else {
    body = <PayCard key={debt.id} obligation={debt} onChange={reload} />;
  }

  const page = (
    <TabScreen withTabBar={false} contentContainerStyle={[styles.content, !isWide && styles.fill]}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" label="Back" onPress={goBack} />
        <Text style={[theme.type.heading, styles.title]} numberOfLines={2} accessibilityRole="header">
          {debt ? (payable ? `Pay ${who}` : `Payment to ${who}`) : 'Pay'}
        </Text>
        <View style={styles.balance} />
      </View>
      {body}
      {payable && <Text style={theme.type.caption}>{moneyTerms(firstName(debt.other_name, "the person you're paying"))}</Text>}
      {debt?.collection_id
        ? <Button title="See the collection" variant="ghost" onPress={() => router.push(`/collect/${debt.collection_id}`)} style={{ alignSelf: 'flex-start' }} />
        : debt && <Button title="Open the event" variant="ghost" onPress={() => router.push(`/event/${debt.event_id}`)} style={{ alignSelf: 'flex-start' }} />}
    </TabScreen>
  );

  // Desktop keeps the rail, like event pages and Activity
  return <WithTopBar>{page}</WithTopBar>;
}

const useStyles = makeStyles(() => ({
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  fill: { flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  title: { flex: 1, textAlign: 'center' },
  // Same width as the back button, so the title sits in the middle
  balance: { width: 44 },
  loading: { paddingVertical: Space.xxxl, alignItems: 'center' },
}));
