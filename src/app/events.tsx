import EventRow, { EventsFailed } from '@/components/home/EventRow';
import FloatingButton, { FLOATING_SIZE, FloatingSlot } from '@/components/event/FloatingButton';
import { WithTopBar } from '@/components/nav/AppTabBar';
import { ChipRow } from '@/components/ui/Chip';
import { ListGroup } from '@/components/ui/ListRow';
import Screen from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import { Space } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { EventWithRole, splitByNow, useMyEvents, when } from '@/hooks/useMyEvents';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { format } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';

type Filter = 'upcoming' | 'hosting' | 'invites' | 'past';

const EMPTY: Record<Filter, string> = {
  upcoming: 'Nothing coming up. Plan something and invite your people.',
  hosting: 'Nothing hosted coming up. Plan something and invite your people.',
  invites: "No invites waiting. When someone invites you, it'll land here.",
  past: 'Events you host or go to show up here afterwards.',
};

// What you did about an event that's over
function wentOrNot(e: EventWithRole) {
  if (e.role === 'host') return 'Hosting';
  return { yes: 'You went', maybe: 'You said maybe', no: "You couldn't go" }[e.rsvpStatus ?? ''] ?? 'No answer';
}

// Newest first, under "December", or "December 2025" for other years
function byMonth(past: EventWithRole[]) {
  const thisYear = new Date().getFullYear();
  const months: { label: string; events: EventWithRole[] }[] = [];
  for (const e of past) {
    const d = new Date(e.date);
    const label = format(d, d.getFullYear() === thisYear ? 'MMMM' : 'MMMM yyyy');
    if (months[months.length - 1]?.label === label) months[months.length - 1].events.push(e);
    else months.push({ label, events: [e] });
  }
  return months;
}

/** All events (#392), pushed from Home: everything coming up and everything past. */
export default function AllEventsScreen() {
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const [filter, setFilter] = useState<Filter>(show === 'past' ? 'past' : 'upcoming');
  const { events, loading, loadError, refreshing, refresh, reload } = useMyEvents();
  usePageTitle('All events');

  const { upcoming, past } = splitByNow(events);
  const invites = upcoming.filter((e) => e.rsvpStatus === 'invited');
  const coming = { upcoming, hosting: upcoming.filter((e) => e.role === 'host'), invites };
  const open = (id: string) => router.push(`/event/${id}`);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  const empty = <Text style={[theme.type.bodySecondary, styles.empty]}>{EMPTY[filter]}</Text>;
  const list = filter === 'past' ? (
    past.length === 0 ? empty : byMonth(past).map((month) => (
      <View key={month.label} style={styles.month}>
        <Text style={theme.type.label} accessibilityRole="header">{month.label}</Text>
        <ListGroup>
          {month.events.map((e) => (
            <EventRow key={e.id} event={e} answer={false} onPress={() => open(e.id)}
              parts={[e.kind === 'open' ? 'Time TBD' : format(new Date(e.date), 'EEE d MMM'), wentOrNot(e)]} />
          ))}
        </ListGroup>
      </View>
    ))
  ) : coming[filter].length === 0 ? empty : (
    <ListGroup>
      {coming[filter].map((e) => (
        // Under Invites the Answer button already says it
        <EventRow key={e.id} event={e} onPress={() => open(e.id)} parts={filter === 'invites' ? [when(e)] : undefined} />
      ))}
    </ListGroup>
  );

  const page = loading ? (
    <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>
  ) : (
    <View style={styles.page}>
      <TabScreen
        withTabBar={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.textSecondary} />}
      >
        <Text style={theme.type.title} accessibilityRole="header">All events</Text>
        {loadError ? <EventsFailed error={loadError} onRetry={reload} /> : (
          <>
            <ChipRow<Filter>
              options={[
                { value: 'upcoming', label: 'Upcoming' },
                { value: 'hosting', label: 'Hosting' },
                { value: 'invites', label: 'Invites', count: invites.length || undefined },
                { value: 'past', label: 'Past' },
              ]}
              value={filter}
              onChange={setFilter}
            />
            {list}
          </>
        )}
        {/* So the last row scrolls clear of the back button */}
        {!isWide && <View style={{ height: FLOATING_SIZE }} />}
      </TabScreen>
      {!isWide && (
        <FloatingSlot side="left" away={false}>
          <FloatingButton icon="chevron-back" label="Back" onPress={goBack} />
        </FloatingSlot>
      )}
    </View>
  );

  // Desktop keeps the top bar, with Events still lit
  return <WithTopBar>{page}</WithTopBar>;
}

const useStyles = makeStyles(() => ({
  page: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center' },
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  month: { gap: Space.sm },
  empty: { textAlign: 'center', paddingVertical: Space.lg },
}));
