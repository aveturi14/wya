import ArrivalCelebration from '@/components/event/ArrivalCelebration';
import ChatTab from '@/components/event/ChatTab';
import DetailsTab from '@/components/event/DetailsTab';
import EventMenu from '@/components/event/EventMenu';
import EventPoster, { eventWhen } from '@/components/event/EventPoster';
import { shareInvite } from '@/components/event/eventLinks';
import GuestSheet, { useGuestActions } from '@/components/event/GuestSheet';
import HostTools, { JoinRequests } from '@/components/event/HostTools';
import MoneyTab from '@/components/event/MoneyTab';
import PhotosTab from '@/components/event/PhotosTab';
import RsvpBar from '@/components/event/RsvpBar';
import { useMoneyRows } from '@/components/event/useMoneyRows';
import WhosGoing from '@/components/event/WhosGoing';
import InvitePeople from '@/components/InvitePeople';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Confetti from '@/components/ui/Confetti';
import EmptyState from '@/components/ui/EmptyState';
import EventTabs from '@/components/ui/EventTabs';
import IconButton from '@/components/ui/IconButton';
import Screen from '@/components/ui/Screen';
import { useTopInset } from '@/components/ui/TabScreen';
import TitleBar from '@/components/ui/TitleBar';
import { eventTheme } from '@/constants/eventThemes';
import { Motion } from '@/constants/motion';
import { Radius, Space } from '@/constants/theme';
import { useEventChat } from '@/hooks/useEventChat';
import { useEventPage } from '@/hooks/useEventPage';
import { useLayout } from '@/hooks/useLayout';
import { useObligations } from '@/hooks/useObligations';
import { usePageTitle } from '@/hooks/usePageTitle';
import { TOP_BAR_SPACE } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { canInvitePeople } from '@/lib/inviteAccess';
import { takeInviteArrival } from '@/lib/inviteArrival';
import { supabase } from '@/lib/supabase';
import { RsvpStatus } from '@/lib/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

type Tab = 'details' | 'chat' | 'bills' | 'photos';
const RAIL = 340; // the desktop card with what you act on (D2)
// Sticky is a web style; elsewhere the rail simply stays at the top
const STICKY = { position: 'sticky', top: TOP_BAR_SPACE } as any;

// Chats links straight to an event's chat (?tab=chat), Activity to its album (?tab=photos);
// Money keeps the value "bills" so ?tab=bills links keep working (decision 4)
const tabFrom = (t?: string): Tab => (t === 'chat' || t === 'photos' || t === 'bills' ? t : t === 'money' ? 'bills' : 'details');

export default function EventScreen() {
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { user, event, host, rsvp, guests, loading, loadError, inviteCode, collection, focusTick, reload, reloadCollection, answer } = useEventPage(id);
  const userId = user?.id;
  const [arrival, setArrival] = useState<{ eventId: string; userId: string }>();
  useEffect(() => {
    if (id && userId && takeInviteArrival(id, userId)) setArrival({ eventId: id, userId });
  }, [id, userId]);
  const arriving = !!arrival && arrival.eventId === id && arrival.userId === userId;
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { isWide, width } = useLayout();
  const topInset = useTopInset();
  const { obligations, reload: reloadObligations } = useObligations();
  const [chosenTab, setTab] = useState<Tab>(() => tabFrom(initialTab));
  // Side tasks open as sheets over the event
  const [sheet, setSheet] = useState<'guests' | 'invite' | 'menu' | null>(null);
  const [confetti, setConfetti] = useState(0);
  const [railHeight, setRailHeight] = useState(0);
  usePageTitle(event?.title);
  const guestActions = useGuestActions(id, reload);

  const isHost = !!event && event.host_id === userId;
  const isGoing = isHost || (rsvp?.status === 'yes' && rsvp.attended !== false);
  // On the event's bills: the host or any guest, except someone still asking to join or marked absent (8.18)
  const onBills = isHost || (!!rsvp && rsvp.status !== 'requested' && rsvp.attended !== false);
  const canChat = isHost || rsvp?.status === 'yes' || rsvp?.status === 'maybe';
  // Declined and waiting guests have no album (the database refuses it too)
  const seesPhotos = isHost || (!!rsvp && rsvp.status !== 'no' && rsvp.status !== 'requested');
  const tab: Tab = (chosenTab === 'bills' && !onBills) || (chosenTab === 'photos' && !seesPhotos) ? 'details' : chosenTab;

  const chat = useEventChat({ id, userId, isHost, active: tab === 'chat' && canChat, onOpenBills: () => setTab('bills') });
  const money = useMoneyRows({ eventId: id, collection, obligations, version: focusTick });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  if (loading) return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;
  if (!event && loadError) return (
    <Screen style={styles.center}>
      <EmptyState
        icon="cloud-offline-outline"
        title="Couldn't load this event"
        body={friendlyError(loadError)}
        action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={reload} />}
      />
    </Screen>
  );
  // Also shown to people who weren't invited, since they can't read the event
  if (!event) return (
    <Screen style={styles.center}>
      <EmptyState
        icon="eye-off-outline"
        title="Event not found"
        body="It may have been deleted, or you haven't been invited."
        action={<Button title="Go home" onPress={() => router.replace('/(tabs)/home')} />}
      />
    </Screen>
  );

  const t = eventTheme(event.theme);
  const hostFirst = host?.full_name?.split(' ')[0] ?? 'the host';
  const going = guests.filter((g) => g.status === 'yes').map((g) => ({ id: g.user_id, name: g.full_name, avatarUrl: g.avatar_url }));
  const maybeCount = guests.filter((g) => g.status === 'maybe').length;
  // Guest limit (8.1): guests see Going rows in the guest list, so this count is right for them too
  const spotsLeft = event.max_guests != null ? Math.max(0, event.max_guests - going.length) : null;
  const canInvite = canInvitePeople({ isHost, allowGuestInvites: event.allow_guest_invites, status: rsvp?.status });
  // The host has one way in: Invite, among their tools (J5)
  const share = inviteCode && !isHost ? () => shareInvite(event, host?.full_name, inviteCode) : undefined;
  const mute = !isHost && rsvp && host ? { hostId: host.id, hostName: hostFirst } : undefined;
  const openMenu = share || mute || (canInvite && !isHost) ? () => setSheet('menu') : undefined;

  // First names for poll voters and open-event answers: the host, plus Going/Maybe guests
  const nameOf = (who: string | null) => {
    if (!who) return null;
    const full = who === event.host_id ? host?.full_name : guests.find((g) => g.user_id === who)?.full_name;
    return full?.split(' ')[0] ?? null;
  };

  const remind = async () => {
    const { data, error } = await supabase.rpc('remind_unanswered', { p_event_id: id });
    if (error) {
      showAlert(error.hint === 'rate_limited' ? 'Already reminded' : 'Could not send reminders',
        error.hint === 'rate_limited' ? 'You can nudge people once every 12 hours.' : error.message);
      return;
    }
    showAlert('Reminder sent', data === 1 ? '1 person got a nudge in Activity.' : `${data ?? 0} people got a nudge in Activity.`);
  };

  // Committing is the whole point of wya, so it gets a celebration
  const answerRsvp = async (status: RsvpStatus) => {
    const wasGoing = rsvp?.status === 'yes';
    const saved = await answer(status);
    if (saved && status === 'yes' && !wasGoing) setConfetti((n) => n + 1);
    return saved;
  };

  // Cards of their own: under the host's tools on a phone, in the main column on a laptop
  const requests = isHost && (
    <JoinRequests guests={guests} onApprove={guestActions.approve} onDecline={guestActions.decline} onMore={() => setSheet('guests')} />
  );

  // What you do here: the host's tools, or a guest's answer
  const action = isHost ? (
    <>
      <HostTools
        guests={guests}
        maxGuests={event.max_guests}
        theme={event.theme}
        onInvite={() => setSheet('invite')}
        onRemind={remind}
        onManage={() => router.push(`/event/manage/${id}`)}
        onGuests={() => setSheet('guests')}
      />
      {!isWide && requests}
    </>
  ) : rsvp?.status === 'requested' ? (
    <Card style={{ gap: Space.xs }}>
      <Text style={theme.type.cardTitle}>{host?.full_name?.split(' ')[0] ?? 'The host'} will let you know</Text>
      <Text style={theme.type.bodySecondary}>You asked to join. You'll get a note in Activity when they answer.</Text>
    </Card>
  ) : rsvp ? (
    <RsvpBar event={event} rsvp={rsvp} spotsLeft={spotsLeft} stacked={isWide} onAnswer={answerRsvp} />
  ) : null;

  const whosGoing = <WhosGoing going={going} maybe={maybeCount} onPress={() => setSheet('guests')} />;

  const tabs = (
    <EventTabs<Tab>
      options={[
        { value: 'details', label: 'Details' },
        { value: 'chat', label: 'Chat' },
        ...(onBills ? [{ value: 'bills' as const, label: 'Money' }] : []),
        ...(seesPhotos ? [{ value: 'photos' as const, label: 'Photos' }] : []),
      ]}
      value={tab}
      onChange={setTab}
      style={isWide && tab === 'details' ? { maxWidth: 520 } : undefined}
    />
  );

  const extras = (
    <>
      <GuestSheet eventId={id} visible={sheet === 'guests'} onClose={() => setSheet(null)} guests={guests} isHost={isHost} subtitle={`${going.length} going · ${maybeCount} maybe`} onChanged={reload} onRemind={remind} />
      <EventMenu visible={sheet === 'menu'} onClose={() => setSheet(null)} mute={mute} onShare={share} onInvite={canInvite && !isHost ? () => setSheet('invite') : undefined} />
      {canInvite && (
        <InvitePeople eventId={id} existing={[event.host_id, ...guests.map((g) => g.user_id)]} visible={sheet === 'invite'} onClose={() => setSheet(null)} />
      )}
      <Confetti burstKey={confetti} colors={[t.a, t.b]} />
      {arriving && <ArrivalCelebration colors={[t.a, t.b]} />}
    </>
  );

  // Inside the event (chat, money, photos): the plain title bar, no poster and no colour (rule 2)
  if (tab !== 'details') {
    return (
      <Screen maxWidth={isWide ? 760 : undefined}>
        <Animated.View entering={FadeIn.duration(Motion.base)}>
          <View style={{ paddingTop: isWide ? TOP_BAR_SPACE : topInset }}>
            <TitleBar
              title={event.title}
              date={eventWhen(event)}
              onBack={goBack}
              action={openMenu && <IconButton icon="ellipsis-horizontal" label="More" onPress={openMenu} />}
            />
          </View>
        </Animated.View>
        <View style={[styles.pad, { paddingBottom: Space.sm }]}>{tabs}</View>
        {/* One place for each tab: Chat, Money, Photos */}
        {tab === 'chat' ? (
          <ChatTab chat={chat} event={event} host={host} guests={guests} userId={userId} isHost={isHost} isGoing={isGoing} canChat={canChat} nameOf={nameOf} focusTick={focusTick} />
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.pad, styles.tabBody]}>
            {tab === 'bills'
              ? <MoneyTab eventId={id} userId={userId} canStart={onBills} obligations={obligations} onPaid={reloadObligations} focusTick={focusTick} />
              : <PhotosTab eventId={id} theme={event.theme} />}
          </ScrollView>
        )}
        {extras}
      </Screen>
    );
  }

  const poster = <EventPoster event={event} host={host} isHost={isHost} onBack={goBack} onMore={openMenu} endInset={isWide ? RAIL + 40 : undefined} />;
  const details = (
    <DetailsTab
      event={event}
      rsvp={rsvp}
      isHost={isHost}
      isGoing={isGoing}
      userId={userId}
      hostName={hostFirst}
      collection={collection}
      money={isWide ? undefined : money}
      whosGoing={isWide || isHost ? undefined : whosGoing}
      nameOf={nameOf}
      onChanged={reload}
      onCollectionCreated={reloadCollection}
      onSaveNote={(note) => answer(rsvp!.status, note)}
    />
  );

  if (!isWide) {
    return (
      <Screen>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Space.xxxl }}>
          {poster}
          <View style={[styles.pad, styles.underPoster]}>
            {action}
            {tabs}
            {details}
          </View>
        </ScrollView>
        {extras}
      </Screen>
    );
  }

  // Desktop (D2): content on the left, what you act on in a card that stays in view on the right
  const row = Math.min(1040, width - Space.lg * 2);
  return (
    <Screen maxWidth={Number.MAX_SAFE_INTEGER}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Space.xxxl }}>
        {/* At least as tall as the rail, which hangs over the poster and takes no room of its own */}
        <View style={{ minHeight: TOP_BAR_SPACE + Space.xxl + railHeight }}>
          {poster}
          <View style={{ alignSelf: 'center', width: row, paddingRight: RAIL + 40, gap: Space.lg }}>
            {tabs}
            {requests}
            {details}
          </View>
          <View style={styles.railLayer}>
            <View style={{ width: row, alignItems: 'flex-end', pointerEvents: 'box-none' }}>
              <View style={[styles.rail, STICKY]} onLayout={(e) => setRailHeight(e.nativeEvent.layout.height)}>
                {action}
                {money.rows}
                {money.card}
                {!isHost && whosGoing}
                {share && <Button title="Share invite" icon="share-outline" variant="ghost" size="sm" onPress={share} />}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
      {extras}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center', alignItems: 'center', padding: Space.xl },
  pad: { paddingHorizontal: Space.lg },
  // Pulled up into the poster's fade, as in G7; still on the page colour
  underPoster: { marginTop: -Space.xl, gap: Space.lg },
  tabBody: { paddingTop: Space.md, paddingBottom: Space.xxxl, gap: Space.lg },
  railLayer: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', pointerEvents: 'box-none' },
  rail: { width: RAIL, marginTop: TOP_BAR_SPACE + Space.lg, gap: Space.md, padding: Space.lg, borderRadius: Radius.xl, backgroundColor: t.colors.surface, boxShadow: '0px 14px 40px -18px rgba(0, 0, 0, 0.35)' },
}));
