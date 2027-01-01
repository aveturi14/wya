import AskSheet, { AskPrefill } from '@/components/money/AskSheet';
import MoneyNeeds from '@/components/money/MoneyNeeds';
import PeopleList from '@/components/money/PeopleList';
import PersonView from '@/components/money/PersonView';
import { groupPeople, moneyTotals, needsYou } from '@/components/money/people';
import AmountTotal from '@/components/ui/AmountTotal';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import TabScreen from '@/components/ui/TabScreen';
import { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import { Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTheme } from '@/hooks/useTheme';
import { useMyCollections } from '@/lib/collections';
import { useDues } from '@/lib/dues';
import { friendlyError } from '@/lib/errors';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

/**
 * The Money tab (M1, D6; J8 #322): what you owe and are owed across every event,
 * collections included. Two totals (each direction in full), then what needs you, then one row per person (netted).
 * On a phone a person opens on their own page (/money/<id>, M2); on a laptop the
 * people sit on the left and the selected person on the right. Old `/dues` links land here.
 */
export default function MoneyScreen() {
  const { theme } = useTheme();
  const { isWide } = useLayout();
  const router = useRouter();
  const { dues, error, reload } = useDues();
  const { collections } = useMyCollections();
  const asks = collections.filter((c) => c.role === 'organiser' && c.refund_requests > 0);
  const [selected, setSelected] = useState<string | null>(null);
  const [ask, setAsk] = useState<AskPrefill | null>(null);
  usePageTitle('Money');

  const people = groupPeople(dues ?? []);
  const totals = moneyTotals(people);
  const person = people.find((p) => p.id === selected) ?? people[0];

  let body;
  if (error && dues == null) {
    body = <EmptyState icon="cloud-offline-outline" title="Couldn't load your money" body={friendlyError(error)} action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={reload} />} />;
  } else if (dues == null) {
    body = <View style={{ paddingVertical: Space.xxl, alignItems: 'center' }}><ActivityIndicator color={theme.colors.textSecondary} /></View>;
  } else if (people.length === 0) {
    // A refund someone asked for is in neither total, so it can be all that's here
    body = <><MoneyNeeds needs={[]} asks={asks} /><EmptyState icon="checkmark-circle-outline" title="You're all square" body="When you split a bill or chip in for something, who owes who shows up here." /></>;
  } else {
    body = (
      <>
        <MoneyNeeds needs={needsYou(dues)} asks={asks} onChange={reload} />
        <View style={{ gap: Space.sm }}>
          <Text style={theme.type.label} accessibilityRole="header">People</Text>
          <PeopleList people={people} selectedId={isWide ? person?.id : null} onSelect={(p) => (isWide ? setSelected(p.id) : router.push(`/money/${p.id}`))} />
        </View>
      </>
    );
  }

  const side = (
    <View style={{ gap: Space.lg, flex: isWide ? undefined : 1 }}>
      <Text style={[theme.type.title, isWide && theme.type.display]} accessibilityRole="header">Money</Text>
      {dues != null && <AmountTotal oweCents={totals.owe} owedCents={totals.owed} />}
      {body}
      <Button title="Ask for money" icon="cash-outline" onPress={() => setAsk({})} />
      <Text style={theme.type.caption}>Pay by PayID from your bank. It counts once the person you paid confirms it.</Text>
    </View>
  );

  return (
    <TabScreen
      maxWidth={isWide ? MAX_WIDE_CONTENT_WIDTH : undefined}
      contentContainerStyle={{ paddingHorizontal: isWide ? Space.xxl : Space.lg, paddingTop: isWide ? 0 : Space.md }}
    >
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: Space.xxl, alignItems: 'flex-start' }}>
          <View style={{ width: 380 }}>{side}</View>
          {person && <View style={{ flex: 1 }}><PersonView key={person.id} person={person} onChange={reload} header /></View>}
        </View>
      ) : side}
      <AskSheet visible={!!ask} prefill={ask ?? undefined} onClose={() => setAsk(null)} onDone={reload} />
    </TabScreen>
  );
}
