import NeedsYou, { NeedsYouItem } from '@/components/NeedsYou';
import AlbumsRow from '@/components/home/AlbumsRow';
import EventRow, { EventsFailed } from '@/components/home/EventRow';
import MovedEvents from '@/components/home/MovedEvents';
import NextUp from '@/components/home/NextUp';
import { rise } from '@/components/home/rise';
import Button from '@/components/ui/Button';
import IconButton from '@/components/ui/IconButton';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { posterDate } from '@/components/ui/Poster';
import Screen, { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import { Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { EventWithRole, movedFrom, splitByNow, standing, useMyEvents, when } from '@/hooks/useMyEvents';
import { useObligations } from '@/hooks/useObligations';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useUnread } from '@/hooks/useUnread';
import { firstName as first, refundAskLine, useMyCollections } from '@/lib/collections';
import { movedTo } from '@/lib/events';
import { formatMoney, isAwaiting } from '@/lib/pledges';
import { supabase } from '@/lib/supabase';
import { format, formatDistanceToNowStrict, isSameDay, isToday, isTomorrow } from 'date-fns';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

type OpenBill = {
  receipt_id: string; event_id: string; event_title: string; description: string; payer_name: string | null;
  total_cents: number; share_cents: number | null; claimed: boolean;
};

/** "in 2 days", "tomorrow", "tonight": kept current while the page is open. */
function useCountdown(date?: string) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!date) return;
    const t = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, [date]);
  if (!date) return '';
  const d = new Date(date);
  if (d.getTime() <= Date.now()) return 'on now';
  if (isToday(d)) return d.getHours() >= 17 ? 'tonight' : `in ${formatDistanceToNowStrict(d)}`;
  if (isTomorrow(d)) return 'tomorrow';
  return `in ${formatDistanceToNowStrict(d, { unit: 'day', roundingMethod: 'ceil' })}`;
}

/** Home (docs/redesign/HOME-PAGE.md): what needs you, the next event, then the doors to the rest. */
export default function HomeScreen() {
  const { user, profile } = useAuth();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { activity: unreadActivity } = useUnread();
  usePageTitle('Your events');
  const { events, asked, loading, loadError, refreshing, refresh, reload } = useMyEvents();
  // Bills waiting for you to tick what you had (8.18)
  const [openBills, setOpenBills] = useState<OpenBill[]>([]);
  // M9: rows rise in on the first load only, never on refresh or tab return
  const [entered, setEntered] = useState(false);
  // Several new dates are answered in one list; kept as it opened, so answered ones stay in view
  const [moving, setMoving] = useState<{ open: boolean; events: EventWithRole[] }>({ open: false, events: [] });
  const { isWide } = useLayout();
  const { obligations } = useObligations();
  const { collections } = useMyCollections(!!user);

  const fetchBills = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.rpc('get_my_open_receipts');
    setOpenBills((data ?? []) as OpenBill[]);
  }, [user]);
  useFocusEffect(useCallback(() => { fetchBills(); }, [fetchBills]));
  useEffect(() => { if (!loading && !entered) setEntered(true); }, [loading, entered]);

  const { upcoming: upcomingAll, past } = splitByNow(events);
  // Open events (8.7) are still picking a time, so they aren't the next plan yet
  const nextUp = upcomingAll.find((e) => e.kind !== 'open' && (e.role === 'host' || e.rsvpStatus === 'yes'));
  const countdown = useCountdown(nextUp?.date);

  if (loading) return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;

  const firstName = first(profile?.full_name, 'there');
  // Two on a phone, five beside the side column; the rest are behind All events
  const comingUp = upcomingAll.filter((e) => e.id !== nextUp?.id).slice(0, isWide ? 5 : 2);
  const more = upcomingAll.length - comingUp.length - (nextUp ? 1 : 0);
  const elsewhere = [more > 0 && `${more} more coming`, past.length > 0 && `${past.length} past`].filter(Boolean).join(' · ');
  // K2: nothing coming up (the Past events row below is the way to the old ones)
  const nothingPlanned = upcomingAll.length === 0 && !loadError;

  const openEvent = (id: string) => router.push(`/event/${id}`);
  const planEvent = () => router.push('/(tabs)/create');

  const moved = upcomingAll.filter(movedFrom);
  const needsYou: NeedsYouItem[] = [
    ...moved.map((e): NeedsYouItem => {
      const [was, now] = [movedFrom(e)!, new Date(e.date)];
      const sameDay = isSameDay(was, now);
      return {
        key: `moved:${e.id}`, kind: 'moved', action: 'Answer', about: e.title,
        onPress: () => (moved.length > 1 ? setMoving({ open: true, events: moved }) : openEvent(e.id)),
        title: `${e.title} moved to ${movedTo(was, now)}`,
        subtitle: `${format(now, sameDay ? 'EEE d MMM' : 'h:mm a')} · Was ${movedTo(now, was)}`,
      };
    }),
    // Pledges are switched off: only splits and collection shares are debts here
    ...obligations
      .filter((o) => o.role === 'guest' && o.kind !== 'pledge' && (o.status === 'owed' || o.status === 'disputed'))
      .map((o): NeedsYouItem => {
        const who = first(o.other_name, 'them');
        return {
          key: `owe:${o.id}`, kind: 'owe', action: 'Pay', onPress: () => router.push(`/pay/${o.id}`),
          about: o.event_title,
          title: o.kind === 'collect' ? `Pay ${who} ${formatMoney(o.amount_cents)}` : `You owe ${who} ${formatMoney(o.amount_cents)}`,
          subtitle: o.status === 'disputed'
            ? `${who} hasn't received it · ${o.event_title}`
            : `${o.description ?? 'Your share'} · ${o.event_title}`,
        };
      }),
    // Someone says they paid my split: only I can confirm it, in Money (rule 9). Collections count theirs below.
    ...obligations
      .filter((o) => o.role === 'host' && o.kind === 'split' && isAwaiting(o))
      .map((o): NeedsYouItem => ({
        key: `confirm:${o.id}`, kind: 'confirm', action: 'Check', onPress: () => router.push('/(tabs)/money'),
        about: o.event_title,
        title: `${first(o.other_name)} says they paid ${formatMoney(o.amount_cents)}`,
        subtitle: `${o.description ?? 'Their share'} · ${o.event_title}`,
      })),
    ...openBills.map((b): NeedsYouItem => ({
      key: `bill:${b.receipt_id}`, kind: 'bill', action: b.claimed ? 'Confirm' : 'Pick',
      onPress: () => router.push(`/receipt/${b.receipt_id}`),
      title: b.claimed && b.share_cents != null ? `Confirm your ${formatMoney(b.share_cents)} share` : 'What did you have?',
      subtitle: `${b.event_title} · ${first(b.payer_name)}'s bill`,
      about: b.event_title,
    })),
    // Collections (stage 1.1): payments to confirm, refunds to answer or send (organiser), open ones you could join
    ...collections.flatMap((c): NeedsYouItem[] => {
      const open = () => router.push(`/collect/${c.id}`);
      if (c.role === 'organiser' && c.requests > 0) {
        return [{ key: `collect:${c.id}`, kind: 'collect', action: 'Review', onPress: open, about: c.title,
          title: `${c.requests} ${c.requests === 1 ? 'person wants' : 'people want'} in`, subtitle: `${c.title} · ${formatMoney(c.per_person_cents)} each` }];
      }
      if (c.role === 'organiser' && c.refund_requests > 0) {
        return [{ key: `collect:${c.id}`, kind: 'collect', action: 'Answer', onPress: () => router.push(`/collect/${c.id}?answer=1`), about: c.title,
          title: refundAskLine(c), subtitle: c.title }];
      }
      if (c.role === 'organiser' && c.to_confirm > 0) {
        return [{ key: `collect:${c.id}`, kind: 'collect', action: 'Confirm', onPress: open, about: c.title,
          title: `${c.to_confirm} ${c.to_confirm === 1 ? 'payment' : 'payments'} to confirm`, subtitle: c.title }];
      }
      if (c.role === 'organiser' && c.refunds_due > 0) {
        return [{ key: `collect:${c.id}`, kind: 'collect', action: 'Refund', onPress: open, about: c.title,
          title: `Refund ${c.refunds_due} ${c.refunds_due === 1 ? 'person' : 'people'}`, subtitle: c.title }];
      }
      if (c.role === 'organiser' && c.status === 'funded') {
        return [{ key: `collect:${c.id}`, kind: 'collect', action: 'Book', onPress: open, about: c.title,
          title: `${c.title} is funded`, subtitle: 'Book it, then mark it booked' }];
      }
      if (c.role === 'can_join' && c.status === 'open') {
        return [{ key: `collect:${c.id}`, kind: 'collect', action: 'See', onPress: open, about: c.title,
          title: `${first(c.organiser_name)} is collecting ${formatMoney(c.per_person_cents)} each`, subtitle: `${c.title} · ${c.event_title}` }];
      }
      return [];
    }),
    ...upcomingAll
      .filter((e) => e.rsvpStatus === 'invited')
      .map((e): NeedsYouItem => ({
        key: `invite:${e.id}`, kind: 'invite', action: 'Answer', onPress: () => openEvent(e.id),
        title: 'Are you coming?',
        subtitle: `${e.title} · ${when(e)}`,
        about: e.title,
      })),
  ];

  const greeting = (
    <View style={styles.topRow}>
      <Text style={[styles.greet, isWide && styles.greetWide]} accessibilityRole="header">
        Hey {firstName},{' '}
        <Text style={[styles.serif, isWide && styles.serifWide]}>{nothingPlanned ? 'nothing planned' : 'your week'}</Text>
      </Text>
      {/* Desktop has Activity in the top bar */}
      {!isWide && <IconButton icon="notifications-outline" label="Activity" badge={unreadActivity} onPress={() => router.push('/activity')} />}
    </View>
  );

  const nextUpCard = nextUp && (
    <View style={styles.section}>
      <View style={styles.labelRow}>
        <Text style={theme.type.label} accessibilityRole="header">Next up</Text>
        <Text style={theme.type.label}>{countdown}</Text>
      </View>
      <NextUp
        title={nextUp.title}
        imageUrl={nextUp.cover_image}
        accent={nextUp.poster_line}
        meta={`${posterDate(nextUp.date)} · ${standing(nextUp)}`}
        accessibilityLabel={`Next up: ${nextUp.title}, ${countdown}`}
        onPress={() => openEvent(nextUp.id)}
      />
    </View>
  );

  const door = (title: string, subtitle: string, show?: 'past') => (
    <ListGroup>
      <ListRow title={title} subtitle={subtitle} chevron onPress={() => router.push(show ? { pathname: '/events', params: { show } } : '/events')} />
    </ListGroup>
  );

  // K2: one clear way to start, then the way to past events
  const planSomething = (
    <View style={styles.start}>
      <Text style={[styles.startTitle, isWide && styles.startTitleWide]}>Plans that{'\n'}actually happen</Text>
      <Text style={[theme.type.bodySecondary, styles.startBody]}>Make an event, send the link, and see who's in.</Text>
      <Button title="Plan something" onPress={planEvent} />
    </View>
  );
  // shortcut: one nameless row (the event is hidden until the host lets you in), and it stays after the
  // date if they never answer; naming it needs a database function
  const waiting = asked.length > 0 && (
    <View style={styles.section}>
      <Text style={theme.type.label} accessibilityRole="header">Asked to join</Text>
      <ListGroup>
        <ListRow
          title={asked.length === 1 ? 'Waiting to be let in' : `${asked.length} requests waiting`}
          subtitle="You asked to join. The host will let you know."
          chevron
          onPress={() => openEvent(asked[0])}
        />
      </ListGroup>
    </View>
  );
  const main = loadError ? <EventsFailed error={loadError} onRetry={reload} /> : nothingPlanned ? (
    <>
      {waiting}
      {planSomething}
      {past.length > 0 && door('Past events', `${past.length} ${past.length === 1 ? 'event' : 'events'}`, 'past')}
    </>
  ) : (
    <>
      {nextUpCard}
      {comingUp.length > 0 && (
        <View style={styles.section}>
          <Text style={theme.type.label} accessibilityRole="header">Coming up</Text>
          <ListGroup>
            {comingUp.map((e, i) => (
              <Animated.View key={e.id} entering={entered ? undefined : rise(i)}>
                <EventRow event={e} onPress={() => openEvent(e.id)} />
              </Animated.View>
            ))}
          </ListGroup>
        </View>
      )}
      {waiting}
      {elsewhere !== '' && door('All events', elsewhere)}
    </>
  );

  const albums = <AlbumsRow onPress={() => router.push('/(tabs)/photos')} />;

  return (
    <TabScreen
      maxWidth={isWide ? MAX_WIDE_CONTENT_WIDTH : undefined}
      contentContainerStyle={[styles.content, isWide && styles.contentWide]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { refresh(); fetchBills(); }} tintColor={theme.colors.textSecondary} />}
    >
      {isWide ? (
        <View style={styles.wideRow}>
          <View style={styles.wideMain}>
            {greeting}
            {main}
          </View>
          {/* What needs you and albums stay in view beside the list; "New event" is in the top bar */}
          <View style={styles.aside}>
            <NeedsYou items={needsYou} heading />
            {albums}
          </View>
        </View>
      ) : (
        <>
          {greeting}
          {/* A payment or an answer is more urgent than looking, so Needs you comes first */}
          <NeedsYou items={needsYou} />
          {main}
          {albums}
        </>
      )}
      <MovedEvents
        visible={moving.open}
        events={moving.events}
        onClose={() => setMoving((m) => ({ ...m, open: false }))}
        onOpen={(id) => { setMoving((m) => ({ ...m, open: false })); openEvent(id); }}
        onAnswered={reload}
      />
    </TabScreen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center', alignItems: 'center' },
  // Phones: TabScreen sets the top and bottom padding (safe area, floating bar)
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  contentWide: { paddingHorizontal: Space.xxl, paddingTop: Space.lg, gap: Space.xl },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Space.md },
  greet: { ...t.type.title, flex: 1 },
  greetWide: { ...t.type.hero, fontSize: 40, lineHeight: 46 },
  serif: { fontFamily: Fonts.serif, fontSize: 31, letterSpacing: -0.3 },
  serifWide: { fontSize: 46 },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Space.md, justifyContent: 'space-between', alignItems: 'baseline' },
  section: { gap: Space.sm },
  start: { alignItems: 'center', gap: Space.md, paddingVertical: Space.xl },
  startTitle: { ...t.type.poster, color: t.colors.text, fontSize: 30, lineHeight: 29, textAlign: 'center' },
  startTitleWide: { fontSize: 52, lineHeight: 50 },
  startBody: { textAlign: 'center', maxWidth: 260 },
  wideRow: { flexDirection: 'row', gap: Space.xxl, alignItems: 'flex-start' },
  wideMain: { flex: 1, gap: Space.lg, minWidth: 0 },
  aside: { width: 340, gap: Space.lg, paddingTop: Space.sm },
}));
