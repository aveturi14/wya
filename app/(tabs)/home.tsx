import NeedsYou, { NeedsYouItem } from '@/components/NeedsYou';
import EventRows, { standing, when } from '@/components/home/EventRows';
import NextUp from '@/components/home/NextUp';
import RecentPhotos from '@/components/home/RecentPhotos';
import Button from '@/components/ui/Button';
import { ChipRow } from '@/components/ui/Chip';
import EmptyState from '@/components/ui/EmptyState';
import IconButton from '@/components/ui/IconButton';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import { posterDate } from '@/components/ui/Poster';
import Screen, { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import { eventLead } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { pastEvents, useMyEvents } from '@/hooks/useMyEvents';
import { useObligations } from '@/hooks/useObligations';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { useUnread } from '@/hooks/useUnread';
import { firstName as first, useMyCollections } from '@/lib/collections';
import { friendlyError } from '@/lib/errors';
import { formatMoney, isAwaiting } from '@/lib/pledges';
import { format, formatDistanceToNowStrict, isToday, isTomorrow } from 'date-fns';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';

type Filter = 'upcoming' | 'hosting' | 'invites';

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
  const { events, openBills, loading, error: loadError, reload } = useMyEvents();
  // M9: rows rise in on the first load only, never on refresh or tab return
  const [entered, setEntered] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('upcoming');
  const { isWide } = useLayout();
  const { obligations } = useObligations();
  const { collections } = useMyCollections(!!user);

  useEffect(() => { if (!loading && !entered) setEntered(true); }, [loading, entered]);

  const now = new Date();
  const upcomingAll = events.filter((e) => new Date(e.date) >= now).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  // Open events (8.7) are still picking a time, so they aren't the next plan yet
  const nextUp = upcomingAll.find((e) => e.kind !== 'open' && (e.role === 'host' || e.rsvpStatus === 'yes'));
  const countdown = useCountdown(nextUp?.date);

  if (loading) return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;

  const firstName = first(profile?.full_name, 'there');
  const past = pastEvents(events, now);
  const lists = {
    upcoming: upcomingAll.filter((e) => e.id !== nextUp?.id),
    hosting: upcomingAll.filter((e) => e.role === 'host' && e.id !== nextUp?.id),
    invites: upcomingAll.filter((e) => e.rsvpStatus === 'invited'),
  };
  const shown = lists[filter];
  // K2: nothing coming up (the way to past events still shows below)
  const nothingPlanned = upcomingAll.length === 0 && !loadError;

  const openEvent = (id: string) => router.push(`/event/${id}`);
  const planEvent = () => router.push('/(tabs)/create');

  const needsYou: NeedsYouItem[] = [
    // Pledges are switched off: only splits and collection shares are debts here
    ...obligations
      .filter((o) => o.role === 'guest' && o.kind !== 'pledge' && (o.status === 'owed' || o.status === 'disputed'))
      .map((o): NeedsYouItem => {
        const who = first(o.other_name, 'them');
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
      action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={reload} />}
    />
  );

  const nextUpCard = nextUp && (
    <View style={styles.section}>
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
      ]}
      value={filter}
      onChange={setFilter}
    />
  );

  // Upcoming and Hosting leave out the poster's event, so an empty one says where it went
  const emptyText = {
    upcoming: 'Nothing else coming up. Your next one is above.',
    hosting: nextUp?.role === 'host'
      ? "Nothing else you're hosting. Your next one is above."
      : 'Nothing hosted coming up. Plan something and invite your people.',
    invites: "No invites waiting. When someone invites you, it'll land here.",
  }[filter];

  const list = shown.length > 0 ? <EventRows events={shown} animate={!entered} /> : <Text style={[theme.type.bodySecondary, styles.emptyLine]}>{emptyText}</Text>;

  // K2: one clear way to start
  const { lead, ink } = eventLead('peach');
  const planSomething = (
    <View style={styles.start}>
      <View style={[styles.startCard, { backgroundColor: lead }]}>
        <Text style={[styles.startTitle, isWide && styles.startTitleWide, { color: ink }]}>Plans that{'\n'}actually happen</Text>
        <Text style={[theme.type.body, styles.startBody, { color: ink }]}>Make an event, send the link, and see who's in.</Text>
      </View>
      <Button title="Plan something" onPress={planEvent} />
    </View>
  );
  // Past events have their own page, so Home stays short
  const pastLink = !loadError && past.length > 0 && (
    <ListGroup>
      <ListRow
        icon="time-outline"
        title="Past events"
        trailing={<Text style={theme.type.caption}>{past.length}</Text>}
        chevron
        onPress={() => router.push('/past')}
        accessibilityLabel={`Past events, ${past.length}`}
      />
    </ListGroup>
  );

  const main = loadError ? failedLoad : nothingPlanned ? planSomething : (
    <>
      {nextUpCard}
      {chips}
      {list}
    </>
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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} tintColor={theme.colors.textSecondary} />}
    >
      {isWide ? (
        <View style={styles.wideRow}>
          <View style={styles.wideMain}>
            {greeting}
            {main}
            {pastLink}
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
          {greeting}
          {/* K1: a payment or an answer is more urgent than looking, so Needs you comes first */}
          <NeedsYou items={needsYou} />
          {main}
          {pastLink}
          {recentPhotos}
        </>
      )}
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
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  section: { gap: Space.sm },
  emptyLine: { textAlign: 'center', paddingVertical: Space.lg },
  start: { alignItems: 'center', gap: Space.md },
  startCard: { alignSelf: 'stretch', alignItems: 'center', gap: Space.md, padding: Space.xl, borderRadius: Radius.xl },
  startTitle: { ...t.type.poster, fontSize: 30, lineHeight: 29, textAlign: 'center' },
  startTitleWide: { fontSize: 52, lineHeight: 50 },
  startBody: { textAlign: 'center', maxWidth: 260 },
  wideRow: { flexDirection: 'row', gap: Space.xxl, alignItems: 'flex-start' },
  wideMain: { flex: 1, gap: Space.lg, minWidth: 0 },
  aside: { width: 340, gap: Space.lg, paddingTop: Space.sm },
}));
