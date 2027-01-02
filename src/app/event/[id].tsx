import ArrivalCelebration from '@/components/event/ArrivalCelebration';
import ChatTab from '@/components/event/ChatTab';
import DetailsTab from '@/components/event/DetailsTab';
import EventMenu from '@/components/event/EventMenu';
import EventPoster from '@/components/event/EventPoster';
import EventRows from '@/components/event/EventRows';
import FloatingButton, { FLOATING_SIZE, FloatingSlot } from '@/components/event/FloatingButton';
import FullPage from '@/components/event/FullPage';
import { shareInvite } from '@/components/event/eventLinks';
import GuestSheet, { useGuestActions } from '@/components/event/GuestSheet';
import HostTools, { JoinRequests } from '@/components/event/HostTools';
import MoneyTab from '@/components/event/MoneyTab';
import PhotosTab from '@/components/event/PhotosTab';
import RsvpBar from '@/components/event/RsvpBar';
import { moneyLine, useMoneyRows } from '@/components/event/useMoneyRows';
import WhosGoing from '@/components/event/WhosGoing';
import InvitePeople from '@/components/InvitePeople';
import { EventTopBar, useScreenReader } from '@/components/nav/AppTabBar';
import Button from '@/components/ui/Button';
import Confetti from '@/components/ui/Confetti';
import EmptyState from '@/components/ui/EmptyState';
import Screen from '@/components/ui/Screen';
import { useTopInset } from '@/components/ui/TabScreen';
import { eventTheme } from '@/constants/eventThemes';
import { Motion } from '@/constants/motion';
import { Space } from '@/constants/theme';
import { useEventChat } from '@/hooks/useEventChat';
import { useEventPage } from '@/hooks/useEventPage';
import { useLayout } from '@/hooks/useLayout';
import { useObligations } from '@/hooks/useObligations';
import { useSafety } from '@/hooks/useSafety';
import { usePageTitle } from '@/hooks/usePageTitle';
import { barHiddenAfter, TOP_BAR_SPACE, useTabBarOffset } from '@/hooks/useTabBarSpace';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { friendlyError, isBadId } from '@/lib/errors';
import { canInvitePeople } from '@/lib/inviteAccess';
import { takeInviteArrival } from '@/lib/inviteArrival';
import { supabase } from '@/lib/supabase';
import { RsvpStatus } from '@/lib/types';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

type Tab = 'details' | 'chat' | 'bills' | 'photos';
// Chats links straight to an event's chat (?tab=chat), Activity to its album (?tab=photos);
// Money keeps the value "bills" so ?tab=bills links keep working (decision 4)
const tabFrom = (t?: string): Tab => (t === 'chat' || t === 'photos' || t === 'bills' ? t : t === 'money' ? 'bills' : 'details');

export default function EventScreen() {
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const {
    user, event, host, rsvp, guests, newDate, loading, loadError, inviteCode, collection, focusTick, reload, answer,
    isHost, isGoing, canChat, nameOf,
  } = useEventPage(id);
  const userId = user?.id;
  const [arrival, setArrival] = useState<{ eventId: string; userId: string }>();
  useEffect(() => {
    if (id && userId && takeInviteArrival(id, userId)) setArrival({ eventId: id, userId });
  }, [id, userId]);
  const arriving = !!arrival && arrival.eventId === id && arrival.userId === userId;
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  const topInset = useTopInset();
  const bottom = useTabBarOffset();
  const screenReader = useScreenReader();
  const [hidden, setHidden] = useState(false); // the floating buttons, while you read down the page
  const lastY = useRef(0);
  const { obligations, loaded: obligationsLoaded, reload: reloadObligations } = useObligations();
  const [chosenTab, setTab] = useState<Tab>(() => tabFrom(initialTab));
  // Side tasks open as sheets over the event
  const [sheet, setSheet] = useState<'guests' | 'invite' | 'menu' | null>(null);
  const [confetti, setConfetti] = useState(0);
  usePageTitle(event?.title);
  const guestActions = useGuestActions(id, reload);

  // On the event's bills: the host or any guest, except someone still asking to join or marked absent (8.18)
  const onBills = isHost || (!!rsvp && rsvp.status !== 'requested' && rsvp.attended !== false);
  // Declined and waiting guests have no album (the database refuses it too)
  const seesPhotos = isHost || (!!rsvp && rsvp.status !== 'no' && rsvp.status !== 'requested');
  const tab: Tab = (chosenTab === 'bills' && !onBills) || (chosenTab === 'photos' && !seesPhotos) ? 'details' : chosenTab;

  const safety = useSafety(id, { isHost, hostId: event?.host_id, hostName: host?.full_name?.split(' ')[0] ?? 'The host', version: `${focusTick}:${tab}` });
  const chat = useEventChat({ id, userId, isHost, active: tab === 'chat' && canChat && !safety.off.chat, onRefused: safety.reload });
  const money = useMoneyRows({ collection, version: focusTick });

  // iOS swipe-back would drop you out of the event from inside one of its pages. The swipe
  // belongs to the stack around /event when this is the first screen there, so set both.
  const navigation = useNavigation();
  const inPage = !isWide && tab !== 'details';
  useEffect(() => {
    [navigation, navigation.getParent()].forEach((n) => n?.setOptions({ gestureEnabled: !inPage }));
  }, [navigation, inPage]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  // The layout leaves this page's top bar to the page, so the states before it need one too
  const bare = isWide && <EventTopBar tabs={[]} value="" onChange={() => {}} />;
  if (loading) return <Screen style={styles.center}>{bare}<ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;
  if (!event && loadError && !isBadId(loadError)) return (
    <Screen style={styles.center}>
      {bare}
      <EmptyState
        icon="cloud-offline-outline"
        title="Couldn't load this event"
        body={friendlyError(loadError)}
        action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={reload} />}
      />
    </Screen>
  );
  // Someone waiting to be let in can read their own RSVP, not the event (the database treats them as not a guest)
  if (rsvp?.status === 'requested') return (
    <Screen style={styles.center}>
      {bare}
      <EmptyState
        icon="hourglass-outline"
        title="Waiting to be let in"
        body="You asked to join. The host will let you know."
        action={<Button title="Go home" onPress={() => router.replace('/(tabs)/home')} />}
      />
    </Screen>
  );
  // Also shown to people who weren't invited, since they can't read the event
  if (!event) return (
    <Screen style={styles.center}>
      {bare}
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

  const remind = async (waiting?: string[]) => {
    const { data, error } = await (waiting ? supabase.rpc('remind_new_date', { p_event_id: id, p_user_ids: waiting })
      : supabase.rpc('remind_unanswered', { p_event_id: id }));
    if (error) {
      showAlert(error.hint === 'rate_limited' ? 'Already reminded' : 'Could not send reminders',
        error.hint === 'rate_limited' ? 'You can nudge people once every 12 hours.' : error.message);
      return;
    }
    if (!data) showAlert('No one to remind', waiting ? 'Nobody is left to ask about the new date.' : 'Nobody is waiting to answer or on Maybe.');
    else showAlert('Reminder sent', data === 1 ? '1 person got a nudge in Activity.' : `${data} people got a nudge in Activity.`);
  };

  // Committing is the whole point of wya, so it gets a celebration
  const answerRsvp = async (status: RsvpStatus) => {
    const wasGoing = rsvp?.status === 'yes';
    const saved = await answer(status);
    if (saved && status === 'yes' && !wasGoing) setConfetti((n) => n + 1);
    return saved;
  };

  // Cards of their own, under the host's tools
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
        onRemind={() => remind()}
        newDate={newDate}
        onRemindNewDate={remind}
        onManage={() => router.push(`/event/manage/${id}`)}
        onGuests={() => setSheet('guests')}
      />
      {requests}
    </>
  ) : rsvp ? (
    <>
      <RsvpBar event={event} rsvp={rsvp} spotsLeft={spotsLeft} stacked={isWide} onAnswer={answerRsvp} />
      {rsvp.status === 'no' && money.paid}
    </>
  ) : null;

  const whosGoing = !isHost && <WhosGoing going={going} maybe={maybeCount} onPress={() => setSheet('guests')} />;

  const extras = (
    <>
      <GuestSheet eventId={id} visible={sheet === 'guests'} onClose={() => setSheet(null)} guests={guests} isHost={isHost} subtitle={`${going.length} going · ${maybeCount} maybe`} onChanged={reload} onRemind={() => remind()} safety={safety} host={host ? { user_id: host.id, full_name: host.full_name, avatar_url: host.avatar_url, status: 'yes', additional_details: null } : undefined} />
      <EventMenu visible={sheet === 'menu'} onClose={() => setSheet(null)} mute={mute} onShare={share} onInvite={canInvite && !isHost ? () => setSheet('invite') : undefined} />
      {canInvite && (
        <InvitePeople eventId={id} existing={[event.host_id, ...guests.map((g) => g.user_id)]} visible={sheet === 'invite'} onClose={() => setSheet(null)} />
      )}
      <Confetti burstKey={confetti} colors={[t.a, t.b]} />
      {arriving && <ArrivalCelebration colors={[t.a, t.b]} />}
    </>
  );

  // The event itself: the same on both sizes, with or without a photo
  const summary = (
    <>
      <EventPoster event={event} host={host} isHost={isHost} />
      {action}
      {whosGoing}
    </>
  );
  const details = (
    <DetailsTab
      event={event}
      rsvp={rsvp}
      isHost={isHost}
      userId={userId}
      hostName={hostFirst}
      money={money}
      nameOf={nameOf}
      onChanged={reload}
      onSaveNote={(note) => answer(rsvp!.status, note)}
    />
  );
  // Chat, Money or Photos: a full page on a phone, the right column on a laptop.
  // `leading` is the phone's back arrow.
  const inside = (leading?: ReactNode) => (
    tab === 'chat' ? (
      <ChatTab chat={chat} event={event} userId={userId} isHost={isHost} isGoing={isGoing} canChat={canChat} nameOf={nameOf} focusTick={focusTick} leading={leading} safety={safety} />
    ) : tab === 'bills' ? (
      <MoneyTab eventId={id} userId={userId} canStart={isHost || isGoing} obligations={obligations} onPaid={reloadObligations} focusTick={focusTick} leading={leading} />
    ) : (
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.pad, styles.photos]}>
        <PhotosTab eventId={id} safety={safety} />
      </ScrollView>
    )
  );
  if (!isWide) {
    const open = tab !== 'details';
    const away = hidden && !screenReader;
    const closeArrow = <FloatingButton icon="chevron-back" label="Back" onPress={() => setTab('details')} />;
    return (
      <Screen>
        {/* The page starts under the status bar, so nothing scrolls behind the clock */}
        <View style={{ flex: 1, paddingTop: topInset }} aria-hidden={open}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="interactive"
            scrollEventThrottle={32}
            onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
              const hide = barHiddenAfter(lastY.current, contentOffset.y, contentSize.height - layoutMeasurement.height);
              if (hide === null) return;
              lastY.current = contentOffset.y;
              setHidden(hide);
            }}
            contentContainerStyle={[styles.pad, { paddingTop: Space.md, paddingBottom: bottom + FLOATING_SIZE + Space.xl, gap: Space.lg }]}
          >
            {summary}
            <EventRows
              eventId={id}
              userId={userId}
              canChat={canChat}
              onBills={onBills}
              seesPhotos={seesPhotos}
              money={obligationsLoaded ? moneyLine(obligations, id) : undefined}
              version={`${focusTick}:${tab}:${safety.revision}`}
              off={safety.off}
              ready={safety.loaded}
              // Coming back from a page, the arrow is there again
              onOpen={(page) => { setHidden(false); setTab(page); }}
            />
            {details}
          </ScrollView>
          <FloatingSlot side="left" away={away}><FloatingButton icon="chevron-back" label="Back" onPress={goBack} /></FloatingSlot>
          {openMenu && <FloatingSlot side="right" away={away}><FloatingButton icon="ellipsis-horizontal" label="More" onPress={openMenu} /></FloatingSlot>}
        </View>
        {open && (
          <FullPage event={event} onClose={() => setTab('details')}>
            {tab === 'photos' ? (
              <>
                {inside()}
                <FloatingSlot side="left" away={false}>{closeArrow}</FloatingSlot>
              </>
            ) : inside(closeArrow)}
          </FullPage>
        )}
        {extras}
      </Screen>
    );
  }

  // Desktop: the event stays on the left; the top bar's tabs change the right
  return (
    <Screen maxWidth={Number.MAX_SAFE_INTEGER}>
      <View style={styles.columns}>
        <ScrollView showsVerticalScrollIndicator={false} style={styles.left} contentContainerStyle={[styles.column, { paddingHorizontal: Space.xs }]}>
          {summary}
        </ScrollView>
        <Animated.View key={tab} entering={FadeIn.duration(Motion.base)} style={{ flex: 1 }}>
          {tab === 'details' ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.pad, styles.column]}>{details}</ScrollView>
          ) : inside()}
        </Animated.View>
      </View>
      <EventTopBar<Tab>
        tabs={[
          { value: 'details', label: 'Details' },
          { value: 'chat', label: 'Chat' },
          ...(onBills ? [{ value: 'bills' as const, label: 'Money' }] : []),
          ...(seesPhotos ? [{ value: 'photos' as const, label: 'Photos' }] : []),
        ]}
        value={tab}
        onChange={setTab}
        onMore={openMenu}
      />
      {extras}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  center: { justifyContent: 'center', alignItems: 'center', padding: Space.xl },
  pad: { paddingHorizontal: Space.lg },
  columns: { flex: 1, flexDirection: 'row', gap: Space.lg, width: '100%', maxWidth: 1160, alignSelf: 'center', paddingHorizontal: Space.lg, paddingTop: TOP_BAR_SPACE },
  left: { width: 380, flexGrow: 0, flexShrink: 0 },
  column: { paddingBottom: Space.xxxl, gap: Space.lg },
  photos: { paddingTop: Space.md, paddingBottom: FLOATING_SIZE + Space.xxxl },
}));
