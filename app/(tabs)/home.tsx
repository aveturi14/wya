import NeedsYou, { NeedsYouItem } from '@/components/NeedsYou';
import CardGlow from '@/components/home/CardGlow';
import NextUp from '@/components/home/NextUp';
import RecentPhotos from '@/components/home/RecentPhotos';
import { rise } from '@/components/home/rise';
import Button from '@/components/ui/Button';
import { ChipRow } from '@/components/ui/Chip';
import EmptyState from '@/components/ui/EmptyState';
import EventThumb from '@/components/ui/EventThumb';
import IconButton from '@/components/ui/IconButton';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { posterDate } from '@/components/ui/Poster';
import Screen, { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import { Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { useObligations } from '@/hooks/useObligations';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useUnread } from '@/hooks/useUnread';
import { firstName as first, useMyCollections } from '@/lib/collections';
import { friendlyError } from '@/lib/errors';
import { EVENT_COLUMNS, withAddresses } from '@/lib/events';
import { canMarkAttendance, formatMoney, isAwaiting } from '@/lib/pledges';
import { supabase } from '@/lib/supabase';
import { Event } from '@/lib/types';
import { format, formatDistanceToNowStrict, isToday, isTomorrow } from 'date-fns';
import { useFocusEffect, useRouter } from 'expo-router';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

type EventWithRole = Event & { role: 'host' | 'attending' | 'invited'; rsvpStatus?: string };
type Filter = 'upcoming' | 'hosting' | 'invites' | 'past';

type OpenBill = {
  receipt_id: string; event_id: string; event_title: string; description: string; payer_name: string | null;
  total_cents: number; share_cents: number | null; claimed: boolean;
};

// Where you stand with an event, in a few words
function standing(e: EventWithRole) {
  if (e.role === 'host') return 'Hosting';
  return { yes: "You're in", maybe: 'Maybe', no: "Can't go", requested: 'Asked to join' }[e.rsvpStatus ?? ''] ?? 'Invited';
}

// "Sat 9 Jan · 8 PM", or "Time TBD" while an open event is still picking a time
function when(e: Pick<Event, 'date' | 'kind'>) {
  if (e.kind === 'open') return 'Time TBD';
  const d = new Date(e.date);
  return format(d, d.getMinutes() ? 'EEE d MMM · h:mm a' : 'EEE d MMM · h a');
}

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

/** Home (K1, K2, D5): what needs you, the next event as the one poster, then everything else. */
export default function HomeScreen() {
  const { user, profile } = useAuth();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { activity: unreadActivity } = useUnread();
  usePageTitle('Your events');
  const [events, setEvents] = useState<EventWithRole[]>([]);
  // Hosted events that have started and whose Who came? hasn't been filled in
  const [toMark, setToMark] = useState<EventWithRole[]>([]);
  // Bills waiting for you to tick what you had (8.18)
  const [openBills, setOpenBills] = useState<OpenBill[]>([]);
  const [loading, setLoading] = useState(true);
  // M9: rows rise in on the first load only, never on refresh or tab return
  const [entered, setEntered] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('upcoming');
  // Where the next-up card sits, so its glow can be drawn first (behind everything) at that spot
  const [cardBox, setCardBox] = useState<{ y: number; height: number } | null>(null);
  const { isWide } = useLayout();
  const { obligations } = useObligations();
  const { collections } = useMyCollections(!!user);

  const fetchEvents = useCallback(async () => {
    if (!user) return;
    const [hostedRes, rsvpRes, billsRes] = await Promise.all([
      // Hidden events behind standalone collections (1.1b) aren't events to anyone
      supabase.from('events').select(EVENT_COLUMNS).eq('host_id', user.id).neq('kind', 'collection'),
      supabase.from('rsvps').select(`*, event:events(${EVENT_COLUMNS})`).eq('user_id', user.id),
      supabase.rpc('get_my_open_receipts'),
    ]);
    // A failed read must not look like "nothing planned" (HOME-E4)
    const failed = hostedRes.error ?? rsvpRes.error;
    if (failed) { setLoadError(failed); setLoading(false); setRefreshing(false); return; }
    setLoadError(null);
    setOpenBills((billsRes.data ?? []) as OpenBill[]);
    type Row = Omit<EventWithRole, 'address'>;
    const hosted: Row[] = (hostedRes.data ?? []).map((e) => ({ ...(e as Omit<Event, 'address'>), role: 'host' }));
    const rsvped: Row[] = (rsvpRes.data ?? [])
      .filter((r: any) => r.event && r.event.host_id !== user.id)
      .map((r: any) => ({ ...r.event, role: r.status === 'yes' ? 'attending' : 'invited', rsvpStatus: r.status }));
    const unique = [...hosted, ...rsvped].filter((e, i, arr) => arr.findIndex((x) => x.id === e.id) === i);

    // Who came? is open from the start until 7 days after; one cheap read of the
    // Going rows (hosts can read their events' RSVPs) tells which are still unmarked
    const markable = hosted.filter(canMarkAttendance);
    let unmarked: Row[] = [];
    if (markable.length > 0) {
      const { data: going } = await supabase.from('rsvps').select('event_id, attendance_marked_at')
        .in('event_id', markable.map((e) => e.id)).eq('status', 'yes');
      unmarked = markable.filter((e) => {
        const rows = (going ?? []).filter((r) => r.event_id === e.id);
        return rows.length > 0 && rows.every((r) => r.attendance_marked_at == null);
      });
    }

    setEvents(await withAddresses(unique));
    setToMark(unmarked as EventWithRole[]);
    setLoading(false);
    setRefreshing(false);
  }, [user]);

  // Refresh on focus so events created or joined elsewhere show up right away
  useFocusEffect(useCallback(() => { fetchEvents(); }, [fetchEvents]));
  useEffect(() => { if (!loading && !entered) setEntered(true); }, [loading, entered]);

  const now = new Date();
  const upcomingAll = events.filter((e) => new Date(e.date) >= now).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  // Open events (8.7) are still picking a time, so they aren't the next plan yet
  const nextUp = upcomingAll.find((e) => e.kind !== 'open' && (e.role === 'host' || e.rsvpStatus === 'yes'));
  const countdown = useCountdown(nextUp?.date);

  if (loading) return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there';
  const past = events.filter((e) => new Date(e.date) < now).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const lists: Record<Filter, EventWithRole[]> = {
    upcoming: upcomingAll.filter((e) => e.id !== nextUp?.id),
    hosting: upcomingAll.filter((e) => e.role === 'host'),
    invites: upcomingAll.filter((e) => e.rsvpStatus === 'invited'),
    past,
  };
  const shown = lists[filter];
  // K2: nothing coming up (past events still show below, so the page is never blank)
  const nothingPlanned = upcomingAll.length === 0 && !loadError;

  const openEvent = (id: string) => router.push(`/event/${id}`);
  const planEvent = () => router.push('/(tabs)/create');
  const name = (full: string | null | undefined, fallback: string) => full?.split(' ')[0] ?? fallback;

  const needsYou: NeedsYouItem[] = [
    // Pledges are switched off: only splits and collection shares are debts here
    ...obligations
      .filter((o) => o.role === 'guest' && o.kind !== 'pledge' && (o.status === 'owed' || o.status === 'disputed'))
      .map((o): NeedsYouItem => {
        const who = name(o.other_name, 'them');
        return {
          key: `owe:${o.id}`, kind: 'owe', action: 'Pay', onPress: () => router.push(`/pay/${o.id}`),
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
        title: `${name(o.other_name, 'Someone')} says they paid ${formatMoney(o.amount_cents)}`,
        subtitle: `${o.description ?? 'Their share'} · ${o.event_title}`,
      })),
    ...openBills.map((b): NeedsYouItem => ({
      key: `bill:${b.receipt_id}`, kind: 'bill', action: b.claimed ? 'Confirm' : 'Pick',
      onPress: () => router.push(`/receipt/${b.receipt_id}`),
      title: b.claimed && b.share_cents != null ? `Confirm your ${formatMoney(b.share_cents)} share` : 'What did you have?',
      subtitle: `${b.event_title} · ${name(b.payer_name, 'Someone')}'s bill`,
      about: b.event_title,
    })),
    // Collections (stage 1.1): payments to confirm and refunds to send (organiser), open ones you could join
    ...collections.flatMap((c): NeedsYouItem[] => {
      const open = () => router.push(`/collect/${c.id}`);
      if (c.role === 'organiser' && c.requests > 0) {
        return [{ key: `collect:${c.id}`, kind: 'collect', action: 'Review', onPress: open, about: c.title,
          title: `${c.requests} ${c.requests === 1 ? 'person wants' : 'people want'} in`, subtitle: `${c.title} · ${formatMoney(c.per_person_cents)} each` }];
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
    ...toMark.map((e): NeedsYouItem => ({
      key: `attendance:${e.id}`, kind: 'attendance', action: 'Mark', onPress: () => openEvent(e.id),
      title: 'Mark who came',
      subtitle: `${e.title} · started ${formatDistanceToNowStrict(new Date(e.date))} ago`,
      about: e.title,
    })),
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

  const failedLoad = (
    <EmptyState
      icon="cloud-offline-outline"
      title="Couldn't load your events"
      body={friendlyError(loadError)}
      action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={fetchEvents} />}
    />
  );

  const nextUpCard = nextUp && (
    <View style={{ gap: Space.sm }} onLayout={(e) => setCardBox({ y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })}>
      <View style={styles.labelRow}>
        <Text style={theme.type.label} accessibilityRole="header">Next up</Text>
        <Text style={theme.type.caption}>{format(new Date(nextUp.date), 'EEE')} · {countdown}</Text>
      </View>
      <NextUp
        title={nextUp.title}
        theme={nextUp.theme}
        imageUrl={nextUp.cover_image}
        accent={nextUp.poster_line}
        meta={`${posterDate(nextUp.date)} · ${standing(nextUp)}`}
        wide={isWide}
        accessibilityLabel={`Next up: ${nextUp.title}, ${countdown}`}
        onPress={() => openEvent(nextUp.id)}
      />
    </View>
  );

  const chips = (
    <ChipRow<Filter>
      options={[
        { value: 'upcoming', label: 'Upcoming' },
        { value: 'hosting', label: 'Hosting' },
        { value: 'invites', label: 'Invites', count: lists.invites.length || undefined },
        { value: 'past', label: 'Past' },
      ]}
      value={filter}
      onChange={setFilter}
    />
  );

  const emptyText = {
    upcoming: null, // only the next-up event is coming up: it's the poster above
    hosting: 'Nothing hosted coming up. Plan something and invite your people.',
    invites: "No invites waiting. When someone invites you, it'll land here.",
    past: 'Events you host or go to show up here afterwards.',
  }[filter];

  // Rule 7: one poster per page; every other event is a row with a 48pt thumbnail
  const rows = (list: EventWithRole[]) => {
    const items = list.map((e, i) => (
      <Animated.View key={e.id} entering={entered ? undefined : rise(i)}>
        <EventRow event={e} flat={!isWide} onPress={() => openEvent(e.id)} />
      </Animated.View>
    ));
    // Desktop: rows sit on a card (D5). Phones: straight on the page with hairlines (K1).
    return isWide ? <ListGroup>{items}</ListGroup> : (
      <View>{items.map((row, i) => <Fragment key={row.key}>{i > 0 && <View style={styles.hairline} />}{row}</Fragment>)}</View>
    );
  };

  const list = shown.length > 0 ? rows(shown) : emptyText ? <Text style={[theme.type.bodySecondary, styles.emptyLine]}>{emptyText}</Text> : null;

  // K2: one clear way to start, then past events
  const planSomething = (
    <View style={styles.start}>
      <CardGlow theme="peach" />
      <Text style={[styles.startTitle, isWide && styles.startTitleWide]}>Plans that{'\n'}actually happen</Text>
      <Text style={[theme.type.bodySecondary, styles.startBody]}>Make an event, send the link, and see who's in.</Text>
      <Button title="Plan something" onPress={planEvent} />
    </View>
  );
  const pastSection = past.length > 0 && (
    <View style={{ gap: Space.sm }}>
      <Text style={theme.type.label} accessibilityRole="header">Past</Text>
      {rows(past)}
    </View>
  );

  const main = loadError ? failedLoad : nothingPlanned ? (
    <>
      {planSomething}
      {pastSection}
    </>
  ) : (
    <>
      {nextUpCard}
      {chips}
      {list}
    </>
  );

  // M6: colour posters breathe; a photo poster stays still. First child of the column the card
  // is in, so the cards around it paint over the glow. Tall enough for its soft edge to fade out.
  const glow = nextUp && !nextUp.cover_image && !nothingPlanned && !loadError && cardBox && (
    <CardGlow theme={nextUp.theme} top={cardBox.y - GLOW_BLEED} height={cardBox.height + GLOW_BLEED * 2} />
  );

  const recentPhotos = (
    <RecentPhotos
      count={isWide ? 3 : 4}
      onSeeAll={() => router.push('/(tabs)/photos')}
      onOpenAlbum={(id) => router.push({ pathname: '/event/[id]', params: { id, tab: 'photos' } })}
    />
  );

  return (
    <TabScreen
      maxWidth={isWide ? MAX_WIDE_CONTENT_WIDTH : undefined}
      contentContainerStyle={[styles.content, isWide && styles.contentWide]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchEvents(); }} tintColor={theme.colors.textSecondary} />}
    >
      {isWide ? (
        <View style={styles.wideRow}>
          <View style={styles.wideMain}>
            {glow}
            {greeting}
            {main}
          </View>
          {/* D5: what needs you and photos stay in view beside the list */}
          <View style={styles.aside}>
            <NeedsYou items={needsYou} heading />
            {recentPhotos}
            {!nothingPlanned && <Button title="Plan something" onPress={planEvent} />}
          </View>
        </View>
      ) : (
        <>
          {glow}
          {greeting}
          {/* K1: a payment or an answer is more urgent than looking, so Needs you comes first */}
          <NeedsYou items={needsYou} />
          {main}
          {recentPhotos}
        </>
      )}
    </TabScreen>
  );
}

const GLOW_BLEED = 90;

function EventRow({ event, flat, onPress }: { event: EventWithRole; flat?: boolean; onPress: () => void }) {
  const invited = event.rsvpStatus === 'invited';
  const label = `${event.title}, ${when(event)}, ${standing(event)}`;
  return (
    <ListRow
      leading={<EventThumb title={event.title} theme={event.theme} imageUrl={event.cover_image} />}
      title={event.title}
      subtitle={`${when(event)} · ${standing(event)}`}
      subtitleLines={2}
      onPress={onPress}
      style={flat && { paddingHorizontal: 0 }}
      accessibilityLabel={label}
      // Event colour stays on event pages (rule 3): Answer is a quiet button here
      trailing={invited ? <Button title="Answer" size="sm" variant="soft" onPress={onPress} accessibilityLabel={`Answer: ${event.title}`} /> : undefined}
      chevron={!invited}
    />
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
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  hairline: { height: 1, backgroundColor: t.colors.border, marginLeft: 48 + Space.md },
  emptyLine: { textAlign: 'center', paddingVertical: Space.lg },
  start: { alignItems: 'center', gap: Space.md, paddingVertical: Space.xl },
  startTitle: { ...t.type.poster, fontSize: 30, lineHeight: 29, textAlign: 'center' },
  startTitleWide: { fontSize: 52, lineHeight: 50 },
  startBody: { textAlign: 'center', maxWidth: 260 },
  wideRow: { flexDirection: 'row', gap: Space.xxl, alignItems: 'flex-start' },
  wideMain: { flex: 1, gap: Space.lg, minWidth: 0 },
  aside: { width: 340, gap: Space.lg, paddingTop: Space.sm },
}));
