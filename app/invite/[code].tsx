import DeclineSheet from '@/components/invite/DeclineSheet';
import Declined from '@/components/invite/Declined';
import InviteView, { InvitePreview } from '@/components/invite/InviteView';
import SaveAnswerSheet from '@/components/invite/SaveAnswerSheet';
import { Answer } from '@/components/ui/AnswerButtons';
import Button from '@/components/ui/Button';
import Poster from '@/components/ui/Poster';
import Screen, { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import { useTopInset } from '@/components/ui/TabScreen';
import { Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { markInviteArrival } from '@/lib/inviteArrival';
import { supabase } from '@/lib/supabase';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

// What the three answers are called in the database (rsvps.status)
const STATUS = { going: 'yes', maybe: 'maybe', not_going: 'no' } as const;

/**
 * Who this person already is on the event, read without touching the link: opening an invite never
 * uses it up or files a request. Only their own RSVP row and (for the host) the event's host_id are read,
 * both already allowed to them. `failed` is a read that didn't reach the database (not "not a member").
 */
async function findMembership(eventId: string, userId: string): Promise<{ failed: true } | { failed?: false; status: string | null; host: boolean }> {
  const { data: mine, error } = await supabase.from('rsvps').select('status').eq('event_id', eventId).eq('user_id', userId).maybeSingle();
  if (error) return { failed: true };
  if (mine) return { status: mine.status, host: false };
  const { data: event, error: eventError } = await supabase.from('events').select('id, host_id').eq('id', eventId).maybeSingle();
  if (eventError) return { failed: true };
  return { status: null, host: event?.host_id === userId };
}

/**
 * The invite link (G1 to G4, D1; P1 and P5 with a photo). The answer comes first: a signed-out visitor
 * picks I'm in / Maybe / Can't go, and only then saves it with a name and an emailed code. The chosen
 * answer waits in `answerRef` through the code step and the session that follows (and through a retry
 * after a dropped connection); a new link or a sign-out clears it. Joining (accept_invite, which uses the
 * link) happens only when someone who isn't on the event has chosen; people already on it, even through
 * a stopped link, just answer or go to the event. A request to join is never turned into an answer.
 * Can't go from someone not on the event needs no account (J3): a name and note go to the host
 * through decline_invite, and the invite turns into the confirmation (G5, G6). Signed in on an open
 * link, it joins and saves a no like the other answers.
 */
export default function InviteScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session, loading: authLoading } = useAuth();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const topInset = useTopInset();
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState('');
  // The network failed: not the same as a bad link, so offer another go
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Asked to join a link that needs the host's approval
  const [waiting, setWaiting] = useState(false);
  // The answer chosen on the invite, held until it can be saved
  const [answer, setAnswer] = useState<Answer | null>(null);
  const answerRef = useRef<Answer | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetKey, setSheetKey] = useState(0);
  // For the signed-in person: which account the membership was read for, whether they're on the event, and whether it waits for their answer
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [waitingForAnswer, setWaitingForAnswer] = useState(false);
  // Saving a held answer after sign-in: the invite isn't shown meanwhile
  const [finishing, setFinishing] = useState(false);
  const [saving, setSaving] = useState(false);
  // Can't go without joining (G5, then G6 once the host has it)
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declined, setDeclined] = useState(false);
  const userId = session?.user.id;
  const requestGeneration = useRef(0);
  usePageTitle(preview ? `You're invited to ${preview.title}` : "You're invited");

  useEffect(() => {
    const generation = ++requestGeneration.current;
    return () => { if (requestGeneration.current === generation) requestGeneration.current += 1; };
  }, [code, userId]);

  // A different link is a different invite: nothing chosen or learnt for the last one carries over
  useEffect(() => () => {
    answerRef.current = null;
    setAnswer(null); setSheetOpen(false); setWaiting(false); setError(''); setOffline(false);
    setCheckedFor(null); setIsMember(false); setWaitingForAnswer(false); setFinishing(false); setSaving(false); setDeclineOpen(false); setDeclined(false);
  }, [code]);

  // Works logged out: only shows what the invite screen needs, never the address
  useEffect(() => {
    let current = true;
    setLoading(true); setPreview(null);
    const load = async () => {
      const latest = await supabase.rpc('get_invite_preview_v2', { p_code: code });
      if (!current) return;
      const legacy = latest.error?.code === 'PGRST202'
        ? await supabase.rpc('get_invite_preview', { p_code: code })
        : null;
      if (!current) return;
      const legacyRow = legacy?.data?.[0];
      const row = legacy ? (legacyRow && { ...legacyRow, invite_note: null }) : latest.data?.[0];
      setOffline(!!(legacy ? legacy.error : latest.error));
      setPreview((row ?? null) as InvitePreview | null);
      setLoading(false);
    };
    load();
    return () => { current = false; };
  }, [code, attempt]);

  // Saves the answer on the person's own RSVP and opens the event; I'm in arrives with the celebration (M3).
  // `alive` says the screen still wants this (same link, same account).
  const saveAnswer = async (eventId: string, a: Answer, uid: string, alive: () => boolean, stayOnError: boolean) => {
    setSaving(true);
    answerRef.current = null;
    // Never over a request to join: that is the host's to answer
    const { error } = await supabase.from('rsvps').update({ status: STATUS[a] }).eq('event_id', eventId).eq('user_id', uid).neq('status', 'requested');
    if (!alive()) return;
    setSaving(false);
    if (error) {
      // Never reached the database: keep what they chose and offer another go
      if (!error.code && !error.hint) { answerRef.current = a; setFinishing(false); setOffline(true); return; }
      const full = error.hint === 'event_full';
      showAlert(full ? 'This event is full' : "Couldn't save your answer", full ? "The guest limit has been reached. You can still say Maybe." : friendlyError(error, 'Try again in a moment.'));
      // After the code there's nothing left to retry here: the event page has the same buttons
      if (stayOnError) return;
      router.replace(`/event/${eventId}`);
      return;
    }
    if (a === 'going') markInviteArrival(eventId, uid);
    router.replace(`/event/${eventId}`);
  };

  // Someone not on the event yet has chosen: only now does the link get used (accept_invite), then the answer is saved
  const joinAndSave = async (a: Answer, code: string, uid: string, alive: () => boolean) => {
    setSaving(true);
    const { data: eventId, error } = await supabase.rpc('accept_invite', { p_code: code });
    if (!alive()) return;
    setSaving(false);
    // 42501: removed, or the host said no to their request. Don't say which.
    if (error?.code === '42501') { setFinishing(false); setError("You can't join this event. Ask the host if you think that's a mistake."); return; }
    // A PostgREST error without a code never reached the database: keep the answer for the retry
    if (error && !error.code) { answerRef.current = a; setFinishing(false); setOffline(true); return; }
    if (error || !eventId) { setFinishing(false); setError(error ? friendlyError(error, 'This invite link is no longer valid.') : 'This invite link is no longer valid.'); return; }
    // Until the host lets them in, someone asking to join can't open the event
    const { data: mine, error: readError } = await supabase.from('rsvps').select('status').eq('event_id', eventId).eq('user_id', uid).maybeSingle();
    if (!alive()) return;
    if (readError) { answerRef.current = a; setFinishing(false); setOffline(true); return; }
    if (mine?.status === 'requested') { setFinishing(false); setWaiting(true); return; }
    await saveAnswer(eventId, a, uid, alive, false);
  };

  // Once logged in: who are they on this event? Read without using the link.
  useEffect(() => {
    if (loading || authLoading || !preview) return;
    if (!userId) { setCheckedFor(null); setIsMember(false); setWaitingForAnswer(false); setWaiting(false); setFinishing(false); return; }
    let current = true;
    const alive = () => current;
    const check = async () => {
      const m = await findMembership(preview.event_id, userId);
      if (!current) return;
      if (m.failed) { setOffline(true); return; }
      const member = m.host || m.status !== null;
      setIsMember(member); setCheckedFor(userId);
      if (m.status === 'requested') { setWaiting(true); return; }
      const held = answerRef.current;
      if (member) {
        // They chose before signing in: that answer is the one to save
        if (held && !m.host) { setFinishing(true); await saveAnswer(preview.event_id, held, userId, alive, false); return; }
        // Unanswered: the invite waits for one tap. The host, or someone who has answered: straight to the event (a stopped link doesn't matter)
        if (!m.host && m.status === 'invited') { setWaitingForAnswer(true); return; }
        router.replace(`/event/${preview.event_id}`);
        return;
      }
      // Not on it: a stopped link is told so below; an open one waits for their answer (or uses the held one now)
      if (preview.link_status === 'open' && held) { setFinishing(true); await joinAndSave(held, code, userId, alive); }
    };
    check();
    return () => { current = false; };
    // saveAnswer and joinAndSave only read state set before this runs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, authLoading, preview, userId, code, router, attempt]);

  const goHome = () => router.replace(session ? '/(tabs)/home' : '/(auth)/welcome');
  const signIn = () => router.push({ pathname: '/(auth)/login', params: { returnTo: `/invite/${code}` } });

  const onAnswer = (a: Answer) => {
    if (!preview) return;
    const generation = requestGeneration.current;
    const alive = () => requestGeneration.current === generation;
    if (userId && isMember && waitingForAnswer) { saveAnswer(preview.event_id, a, userId, alive, true); return; }
    // No account and no request: the host just hears it (a member's no is saved on their RSVP above)
    if (a === 'not_going' && !isMember && (!userId || preview.requires_approval)) { answerRef.current = null; setDeclineOpen(true); return; }
    setDeclined(false);
    if (userId && !isMember) { joinAndSave(a, code, userId, alive); return; }
    answerRef.current = a;
    setAnswer(a);
    if (!sheetOpen) setSheetKey((key) => key + 1);
    setSheetOpen(true);
  };

  if (loading || authLoading || (preview && session && !error && !waiting && !offline && (checkedFor !== userId || finishing))) {
    return <Screen style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;
  }

  const hostFirst = preview?.host_name?.split(' ')[0] ?? 'the host';

  if (offline) return (
    <Screen style={[styles.center, { gap: Space.lg }]}>
      <Text style={[theme.type.heading, { textAlign: 'center' }]} accessibilityRole="header">Couldn't open the invite</Text>
      <Text style={[theme.type.bodySecondary, { textAlign: 'center', maxWidth: 360 }]}>Check your connection and try again.</Text>
      <Button title="Try again" size="lg" onPress={() => { setOffline(false); setCheckedFor(null); setLoading(true); setAttempt((n) => n + 1); }} style={{ alignSelf: 'stretch', maxWidth: 420 }} />
    </Screen>
  );

  // Wrong link, deleted event, or a link that stopped working: say which, and what to do.
  // Someone already on the event isn't stopped by the link: they got past this above.
  if (!preview || error || (preview.link_status !== 'open' && !isMember)) {
    // A refused join on a link already shown as full, expired or used up gets that card, not the raw error
    const reason = !preview
      ? { title: "This invite doesn't work", body: 'The link may be wrong, or the event was deleted. Ask the host for a new one.' }
      : error && preview.link_status === 'open'
        ? { title: "This invite doesn't work", body: error }
        : {
          expired: { title: 'This invite has expired', body: `The link for ${preview.title} has run out. Ask ${hostFirst} for a new one.` },
          used_up: { title: 'This invite is used up', body: `The link for ${preview.title} has been used as many times as ${hostFirst} allowed. Ask them for a new one.` },
          full: { title: 'This event is full', body: `${preview.title} has hit its guest limit. Ask ${hostFirst} to make room, or watch for the next one.` },
          open: { title: '', body: '' },
        }[preview.link_status];
    return (
      <Screen style={[styles.center, { gap: Space.lg }]}>
        {preview && (
          <View style={styles.greyed} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Poster title={preview.title} theme={preview.theme} imageUrl={preview.cover_image} date={preview.date} open={preview.kind === 'open'} height={200} lift={false} wobble={false} maxTitleSize={34} />
          </View>
        )}
        <View style={{ gap: Space.sm, alignItems: 'center' }}>
          <Text style={[theme.type.heading, { textAlign: 'center' }]} accessibilityRole="header">{reason.title}</Text>
          <Text style={[theme.type.bodySecondary, { textAlign: 'center', maxWidth: 360 }]}>{reason.body}</Text>
        </View>
        <Button title="Go home" variant="soft" size="lg" onPress={goHome} style={{ alignSelf: 'stretch', maxWidth: 420 }} />
        {/* People already on the event can still get in through a link that stopped working */}
        {!session && preview && (
          <Button title="I'm already on it: sign in" variant="ghost" onPress={signIn} />
        )}
      </Screen>
    );
  }

  if (waiting) return (
    <Screen style={[styles.page, { paddingTop: topInset + Space.lg }]} glow={{ theme: preview.theme, imageUrl: preview.cover_image }}>
      <Poster title={preview.title} theme={preview.theme} imageUrl={preview.cover_image} line="you've asked to join" date={preview.date} open={preview.kind === 'open'} place={preview.venue_name} height={230} stickers={[{ label: 'waiting', tone: 'light' }]} />
      <View style={{ gap: Space.sm }}>
        <Text style={theme.type.heading} accessibilityRole="header">{hostFirst} will let you know</Text>
        <Text style={theme.type.bodySecondary}>You asked to join {preview.title}. You'll get a note in Activity when {hostFirst} answers.</Text>
      </View>
      <View style={{ flex: 1 }} />
      <Button title="Go home" variant="soft" size="lg" onPress={() => router.replace('/(tabs)/home')} />
    </Screen>
  );

  return (
    <Screen maxWidth={MAX_WIDE_CONTENT_WIDTH}>
      <InviteView
        preview={preview}
        busy={saving}
        onAnswer={onAnswer}
        onSignIn={session ? undefined : signIn}
        after={declined ? (
          <Declined
            hostFirst={hostFirst}
            onChangeMind={() => onAnswer('going')}
            onMakeEvent={() => router.push(session ? '/(tabs)/create' : { pathname: '/(auth)/register', params: { returnTo: '/(tabs)/create' } })}
          />
        ) : undefined}
      />
      <DeclineSheet
        visible={declineOpen}
        onClose={() => setDeclineOpen(false)}
        onSent={() => { haptics.tap(); setDeclineOpen(false); setDeclined(true); }}
        code={code}
        hostFirst={hostFirst}
      />
      {/* No password: a session appearing runs the check above, which joins and saves the answer (#96) */}
      {!session && answer && (
        <SaveAnswerSheet
          key={sheetKey}
          visible={sheetOpen}
          onClose={() => { answerRef.current = null; setSheetOpen(false); }}
          answer={answer}
          eventTitle={preview.title}
          hostFirst={hostFirst}
          requiresApproval={preview.requires_approval}
        />
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  center: { justifyContent: 'center', alignItems: 'center', padding: Space.xl },
  page: { flexGrow: 1, paddingHorizontal: Space.lg, paddingBottom: Space.xxl, gap: Space.md },
  greyed: { width: 200, opacity: 0.45, filter: 'grayscale(1)' } as any,
}));
