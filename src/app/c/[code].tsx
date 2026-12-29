import EmailCodeSignIn from '@/components/EmailCodeSignIn';
import { EventPhoto, LinkColumns, LinkNote, QuietLink, SenderLine } from '@/components/LinkParts';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Screen, { MAX_CONTENT_WIDTH, MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import { useTopInset } from '@/components/ui/TabScreen';
import { Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLargeText } from '@/hooks/useLargeText';
import { useLayout } from '@/hooks/useLayout';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { confirmAction, showAlert } from '@/lib/alert';
import { collectAction, CollectionPreview, firstName, formatDeadline } from '@/lib/collections';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { moneyTerms } from '@/lib/moneyTerms';
import { formatMoney } from '@/lib/pledges';
import { freshChannel } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { format, isSameDay } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * https://wya.expo.app/c/<code>: the booking page behind a collection link
 * (stage 1.1b). Opens signed out, from a group chat. "I'm in" asks the organiser
 * to let you in; nothing is owed and no PayID is shown until they do. People
 * already on the event join straight away. Never anyone's name but the organiser's.
 * With the event's photo it's M1; on a laptop M2, with or without one (#436).
 */
export default function CollectLinkScreen() {
  const { code, go } = useLocalSearchParams<{ code: string; go?: string }>();
  const { session, loading: authLoading } = useAuth();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const topInset = useTopInset();
  const bottomInset = useSafeAreaInsets().bottom;
  const { isWide } = useLayout();
  const large = useLargeText();
  const [preview, setPreview] = useState<CollectionPreview | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const autoAsked = useRef(false);
  // Signing in with an emailed code happens on this page, so "I'm in" goes through afterwards like ?go=1 does
  const [emailOpen, setEmailOpen] = useState(false);
  const askedByEmail = useRef(false);
  usePageTitle(preview?.link_status === 'open' ? `${preview.title} · ${formatMoney(preview.per_person_cents)} each` : 'Collect money');

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_collection_preview', { p_code: code });
    // A failed read is not a dead link: keep what's on screen, or offer to try again
    setFailed(error);
    if (!error) setPreview((data as CollectionPreview | null) ?? null);
    setLoaded(true);
  }, [code]);
  // Again once signed in, so "me" says where you stand
  useEffect(() => { if (!authLoading) load(); }, [load, authLoading, session?.user.id]);

  // Waiting to be let in: the organiser's answer shows up here without a reload (RLS gives each person only their own request)
  const waitingFor = session && preview?.link_status === 'open' && preview.me === 'requested' ? preview.id : null;
  useEffect(() => {
    if (!waitingFor) return;
    const channel = freshChannel(`collect-link:${waitingFor}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_requests', filter: `collection_id=eq.${waitingFor}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [waitingFor, load]);

  const ask = useCallback(async () => {
    setBusy('ask');
    try {
      const r = await collectAction('request_to_join', { p_code: code }) as { collection_id: string; state: string };
      haptics.success();
      // On the event already, or the organiser: straight to the collection
      if (r.state === 'member' || r.state === 'organiser') router.replace(`/collect/${r.collection_id}`);
      else await load();
    } catch (e) {
      showAlert("Couldn't ask to join", friendlyError(e));
      await load();
    }
    setBusy(null);
  }, [code, load, router]);

  // Back from signing in with ?go=1: the tap they made before signing in goes through
  useEffect(() => {
    if ((go !== '1' && !askedByEmail.current) || autoAsked.current || !session || preview?.link_status !== 'open') return;
    if (preview.status !== 'open' || isFull(preview) || !['none', 'withdrawn', 'approved', 'guest'].includes(preview.me ?? '')) return;
    autoAsked.current = true;
    ask();
  }, [go, session, preview, ask]);

  const goHome = () => router.replace(session ? '/(tabs)/home' : '/(auth)/welcome');

  if (!loaded || authLoading) {
    return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;
  }
  if (!preview && failed) {
    return (
      <Screen style={[styles.bare, { paddingBottom: Math.max(34, bottomInset) }]}>
        <View style={styles.words}>
          <Ionicons name="cloud-offline-outline" size={36} color={theme.colors.textSecondary} />
          <Text style={[theme.type.heading, { textAlign: 'center' }]} accessibilityRole="header">Couldn't load this link</Text>
          <Text style={[theme.type.bodySecondary, { textAlign: 'center', maxWidth: 360 }]}>{friendlyError(failed)}</Text>
        </View>
        <Button title="Try again" size="xl" onPress={() => { setLoaded(false); load(); }} style={{ minHeight: 52 }} />
        <Button title="Go home" variant="ghost" onPress={goHome} />
      </Screen>
    );
  }
  if (!preview || preview.link_status === 'off') {
    return (
      <Screen style={[styles.bare, { paddingBottom: Math.max(34, bottomInset) }]}>
        <View style={styles.words}>
          <Ionicons name="link-outline" size={36} color={theme.colors.textSecondary} />
          <Text style={[theme.type.heading, { textAlign: 'center' }]} accessibilityRole="header">
            {preview ? 'This link is turned off' : "This link doesn't work"}
          </Text>
          <Text style={[theme.type.bodySecondary, { textAlign: 'center', maxWidth: 360 }]}>
            {preview
              ? `${firstName(preview.organiser_name)} turned off the link for ${preview.title}. Ask them for a new one.`
              : 'It may be mistyped, or the organiser made a new one. Ask them to send it again.'}
          </Text>
        </View>
        <Button title="Go home" variant="soft" size="xl" onPress={goHome} style={{ minHeight: 52 }} />
      </Screen>
    );
  }

  const p = preview;
  const org = firstName(p.organiser_name);
  const amount = formatMoney(p.per_person_cents);
  const open = p.status === 'open' && new Date(p.deadline) > new Date();
  const full = isFull(p);
  // ?go=1 asks to join on the way back, so only a way in under "I'm in" sends it: the top bar's "Sign in" doesn't
  const signIn = (returnTo: string) => router.push({ pathname: '/(auth)/login', params: { returnTo } });
  const photo = p.event_image;
  // M1 and M2 are drawn; a phone with no photo keeps the card and notes it had
  const drawn = isWide || !!photo;
  const due = new Date(p.deadline);
  // The time only matters on the day (#436, "Dates and amounts")
  const payBy = isSameDay(due, new Date()) ? formatDeadline(p.deadline) : format(due, 'EEE d MMM');
  const people = `${p.min_people} ${p.min_people === 1 ? 'person' : 'people'}`;

  const report = async () => {
    const ok = await confirmAction('Report this collection?', "Tell us if this looks like a scam or isn't from someone you know. We'll take a look.", 'Report', true);
    if (!ok) return;
    try {
      await collectAction('report_collection', { p_code: code });
      showAlert('Thanks', "We'll take a look. Don't send money if you're unsure.");
    } catch (e) {
      showAlert("Couldn't send that", friendlyError(e));
    }
  };

  // The one next step, by where you stand
  let action: ReactNode;
  if (!session) {
    action = !open ? <Text style={theme.type.bodySecondary}>This collection isn't taking people any more.</Text> : full ? (
      <>
        <Text style={theme.type.bodySecondary}>It's full.</Text>
        {/* Someone already in still needs a way to sign in; no go=1, so nothing is asked */}
        {!isWide && <QuietLink title="I already have an account" onPress={() => signIn(`/c/${code}`)} />}
      </>
    ) : (
      <>
        {/* No password: once the code is in, the session lets the "I'm in" go through (see askedByEmail above) */}
        <Button title={`I'm in, ${amount}`} size="xl" onPress={() => { askedByEmail.current = true; setEmailOpen(true); }} />
        {/* A laptop has "Sign in" in its top bar instead */}
        {!isWide && <View style={{ paddingTop: Space.xs }}><QuietLink title="I already have an account" onPress={() => signIn(`/c/${code}?go=1`)} /></View>}
        {!drawn && <Text style={[theme.type.caption, { textAlign: 'center' }]}>We'll email you a code to sign in. No password needed.</Text>}
      </>
    );
  } else if (p.me === 'organiser' || p.me === 'member') {
    action = (
      <>
        <Text style={theme.type.value}>{p.me === 'organiser' ? "You're collecting this one." : "You're in."}</Text>
        <Button title="Open the collection" size="xl" onPress={() => router.replace(`/collect/${p.id}`)} />
      </>
    );
  } else if (p.me === 'requested') {
    action = (
      <>
        <View style={styles.waiting}>
          <Ionicons name="time-outline" size={18} color={theme.colors.textSecondary} />
          <Text style={[theme.type.body, { flex: 1 }]}>Waiting for {org} to let you in. You don't owe anything until then.</Text>
        </View>
        <Button title="Withdraw my request" variant="ghost" loading={busy === 'withdraw'}
          onPress={async () => {
            setBusy('withdraw');
            try { await collectAction('withdraw_request', { p_collection_id: p.id }); await load(); } catch (e) { showAlert('Something went wrong', friendlyError(e)); }
            setBusy(null);
          }} />
      </>
    );
  } else if (p.me === 'declined') {
    action = <Text style={theme.type.bodySecondary}>{org} said no to this one.</Text>;
  } else if (!open) {
    action = <Text style={theme.type.bodySecondary}>This collection isn't taking people any more.</Text>;
  } else if (full) {
    action = <Text style={theme.type.bodySecondary}>It's full.</Text>;
  } else {
    action = <Button title={`I'm in, ${amount}`} size="xl" loading={busy === 'ask'} onPress={ask} />;
  }

  const reportButton = session && p.me !== 'organiser' && (
    <Button title="Report this" variant="ghost" size="sm" icon="flag-outline" onPress={report} style={{ alignSelf: 'center' }} />
  );
  // Only while there's still a way in: never to the organiser, or someone already let in
  const stillOutside = session ? p.me === 'requested' || (open && !full && ['none', 'withdrawn', 'approved', 'guest'].includes(p.me ?? '')) : open && !full;
  const payLater = stillOutside && `You pay ${org} by PayID once they let you in.`;

  const sender = <SenderLine name={p.organiser_name} url={p.organiser_avatar} seed={p.id} line="is collecting money" />;
  // Never the poster face: money isn't decorated (rule 8)
  const title = <Text style={isWide ? theme.type.display : theme.type.title} accessibilityRole="header">{p.title}</Text>;
  const facts = (
    <View style={[styles.facts, large && styles.factsLarge]}>
      <Fact label="Each" value={amount} />
      <Fact label="Pay by" value={payBy} />
      <Fact label="In so far" value={`${p.joined}${p.max_people ? ` of ${p.max_people}` : ''}`} />
    </View>
  );
  const booking = !!p.merchant_note && <Text style={theme.type.caption}>Booking: {p.merchant_note}</Text>;
  // The safety note: on every open collection, never cut or shortened
  const safetyWords = (
    <>When you pay, check your bank shows <Text style={styles.noteStrong}>{p.organiser_name ?? org}</Text>. If it doesn't, don't send it.</>
  );
  const safety = (
    <>
      {drawn
        ? <LinkNote>{safetyWords}</LinkNote>
        : <Note icon="shield-checkmark-outline">{safetyWords}</Note>}
      {p.me !== 'organiser' && <Text style={theme.type.caption}>{moneyTerms(org)}</Text>}
    </>
  );

  return (
    <Screen maxWidth={isWide ? MAX_WIDE_CONTENT_WIDTH : MAX_CONTENT_WIDTH}>
      {isWide ? (
        <LinkColumns
          onSignIn={session ? undefined : () => signIn(`/c/${code}`)}
          aside={(
            <>
              {facts}
              <View style={styles.actions}>{action}</View>
              {!!payLater && <Text style={styles.para}>{payLater}</Text>}
              {safety}
              {reportButton}
            </>
          )}
        >
          {sender}
          {!!photo && <EventPhoto uri={photo} />}
          {title}
          <Text style={styles.para}>Needs {people} paid by {payBy}, or it closes and anyone who paid sorts it out with {org}.</Text>
          {booking}
        </LinkColumns>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.page, { paddingTop: topInset + 10, paddingBottom: Math.max(34, bottomInset) }]}
          showsVerticalScrollIndicator={false}
        >
          {sender}
          {photo ? (
            <>
              <EventPhoto uri={photo} />
              {title}
              <View style={{ marginTop: 2 }}>{facts}</View>
              {booking}
              <Text style={styles.para}>Needs {people} paid by then, or it closes and anyone who paid sorts it out with {org}. {payLater}</Text>
              {safety}
            </>
          ) : (
            <>
              <Card style={{ gap: Space.md }}>
                {title}
                {facts}
                {booking}
                <Text style={theme.type.caption}>
                  Needs {people} paid. If that doesn't happen by the deadline, it closes and anyone who paid sorts it out with {org}.
                </Text>
              </Card>
              <Note icon="person-outline">
                {org} lets each person in. You only pay once you're in, straight to {org} by PayID from your bank.
              </Note>
              {safety}
            </>
          )}
          {/* What you tap is at the foot, by your thumb; a long page just scrolls to it */}
          <View style={styles.foot}>
            {action}
            {reportButton}
          </View>
        </ScrollView>
      )}
      {/* Outside the two layouts, so resizing the window keeps the step */}
      {!session && <EmailCodeSignIn visible={emailOpen} onClose={() => setEmailOpen(false)} />}
    </Screen>
  );
}

function isFull(p: { max_people: number | null; joined: number }) {
  return p.max_people != null && p.joined >= p.max_people;
}

function Fact({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const large = useLargeText();
  return (
    <View style={[styles.fact, !large && { flex: 1, minWidth: 80 }]} accessible>
      <Text style={theme.type.caption}>{label}</Text>
      <Text style={[theme.type.value, { lineHeight: 20 }]}>{value}</Text>
    </View>
  );
}

function Note({ icon, children }: { icon: keyof typeof Ionicons.glyphMap; children: ReactNode }) {
  const { theme } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.note}>
      <Ionicons name={icon} size={16} color={theme.colors.textSecondary} style={{ marginTop: 2 }} />
      <Text style={[theme.type.caption, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center', alignItems: 'center', padding: Space.xl },
  bare: { paddingHorizontal: 20 },
  words: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Space.sm },
  page: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 20, gap: Space.md },
  facts: { flexDirection: 'row', gap: Space.sm, flexWrap: 'wrap' },
  // No wrap once stacked, or each box is only as wide as its words
  factsLarge: { flexDirection: 'column', flexWrap: 'nowrap' },
  fact: { paddingVertical: 9, paddingHorizontal: 11, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
  para: { ...t.type.bodySecondary, fontSize: 14, lineHeight: 19 },
  note: { flexDirection: 'row', gap: Space.sm, padding: Space.md, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
  noteStrong: { color: t.colors.text, fontFamily: t.type.sectionHeading.fontFamily },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, padding: Space.md, borderRadius: Radius.md, backgroundColor: t.colors.surfaceAlt },
  actions: { gap: 10 },
  foot: { marginTop: 'auto', gap: 10 },
}));
