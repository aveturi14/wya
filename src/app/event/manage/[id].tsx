import { statusChip } from '@/components/collect/CollectCard';
import { eventWhen } from '@/components/event/EventPoster';
import AskSheet from '@/components/money/AskSheet';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import EventThumb from '@/components/ui/EventThumb';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import Sheet from '@/components/ui/Sheet';
import Switch from '@/components/ui/Switch';
import TabScreen from '@/components/ui/TabScreen';
import TextField from '@/components/ui/TextField';
import TitleBar from '@/components/ui/TitleBar';
import { Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { confirmAction, showAlert } from '@/lib/alert';
import { deleteEvent } from '@/lib/album';
import { CollectionStatus } from '@/lib/collections';
import { deleteEventPhotos } from '@/lib/eventPhotos';
import { friendlyError, isBadId } from '@/lib/errors';
import { EVENT_COLUMNS } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { Event } from '@/lib/types';
import { format } from 'date-fns';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

type Invite = { expires_at: string | null; max_uses: number | null; uses: number; requires_approval: boolean };
const BEFORE = { kind: 'before' } as const;
type Editing = 'limit' | 'uses' | 'expiry' | null;

/**
 * Manage (H7): what a host rarely changes, in one calm list. Details, who can get in,
 * money and delete; each row shows its value. Every change saves on its own.
 */
export default function ManageEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { theme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const [event, setEvent] = useState<Event | null>(null);
  // The host can read their own invite row (event_invites policy)
  const [invite, setInvite] = useState<Invite | null>(null);
  const [collection, setCollection] = useState<{ id: string; status: CollectionStatus } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [asking, setAsking] = useState(false);
  const [draft, setDraft] = useState('');
  usePageTitle(event ? `Manage ${event.title}` : 'Manage event');

  const load = useCallback(async () => {
    const [ev, inv, col] = await Promise.all([
      supabase.from('events').select(EVENT_COLUMNS).eq('id', id).maybeSingle(),
      supabase.from('event_invites').select('expires_at, max_uses, uses, requires_approval').eq('event_id', id).maybeSingle(),
      supabase.from('collections').select('id, status').eq('event_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    setLoadError(ev.error ?? inv.error ?? null);
    // Manage never shows the address, so it isn't fetched
    setEvent(ev.data as Event | null);
    setInvite(inv.data);
    setCollection(col.data as { id: string; status: CollectionStatus } | null);
    setLoading(false);
  }, [id]);
  // Again on focus: the details may have just been edited
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const goBack = () => (router.canGoBack() ? router.back() : router.replace(`/event/${id}`));

  if (loading) return <View style={styles.center}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></View>;
  if (loadError && !isBadId(loadError)) return (
    <View style={styles.center}>
      <EmptyState icon="cloud-offline-outline" title="Couldn't load this event" body={friendlyError(loadError)} action={<Button title="Try again" icon="refresh" variant="soft" size="sm" onPress={load} />} />
    </View>
  );
  // Only the host gets here through the app; anyone else sees a dead end
  if (!event || event.host_id !== user?.id) return (
    <View style={styles.center}>
      <EmptyState icon="eye-off-outline" title="Event not found" action={<Button title="Go home" onPress={() => router.replace('/(tabs)/home')} />} />
    </View>
  );

  const saveEvent = async (patch: { max_guests: number | null } | { allow_guest_invites: boolean }) => {
    setEvent({ ...event, ...patch });
    const { error } = await supabase.from('events').update(patch).eq('id', id);
    if (error) { showAlert('Could not save', friendlyError(error)); load(); }
  };

  // The three link settings are saved together, so the other two go back as they are
  const saveLink = async (patch: Partial<Invite>) => {
    if (!invite) return;
    const next = { ...invite, ...patch };
    setInvite(next);
    const { error } = await supabase.rpc('set_invite_limits', {
      // Both are nullable in the database; the generated types can't say so
      p_event_id: id, p_expires_at: next.expires_at as string, p_max_uses: next.max_uses as number, p_requires_approval: next.requires_approval,
    });
    if (error) { showAlert('Could not save', friendlyError(error)); load(); }
  };

  const openNumber = (field: 'limit' | 'uses', value: number | null | undefined) => { setDraft(value == null ? '' : String(value)); setEditing(field); };
  // Empty = no limit; anything else must be a whole number in range
  const max = editing === 'limit' ? 500 : 10000;
  const typed = draft.trim() === '' ? null : Number(draft.trim());
  const valid = typed === null || (Number.isInteger(typed) && typed >= 1 && typed <= max);
  const saveNumber = () => {
    if (!valid) return;
    if (editing === 'limit') saveEvent({ max_guests: typed });
    else saveLink({ max_uses: typed });
    setEditing(null);
  };
  const pickExpiry = (expires_at: string | null) => { saveLink({ expires_at }); setEditing(null); };

  const expiry = !invite?.expires_at ? 'Never'
    : new Date(invite.expires_at).getTime() === new Date(event.date).getTime() ? 'At the start'
      : format(new Date(invite.expires_at), 'd MMM');

  const remove = async () => {
    // Explain the money block before asking for confirmation; the database enforces it too.
    const { data: block } = await supabase.rpc('event_delete_block', { p_event_id: id });
    if (block) {
      showAlert("Can't delete this event", block === 'disputed'
        ? 'A payment on it was once marked as not received, so the event stays. Everyone keeps their record of what was paid.'
        : 'It has payments on it. Everyone keeps their record of what was paid. Cancel its bills and collections first; confirmed payments stay.');
      return;
    }
    const ok = await confirmAction(
      'Delete event',
      `Delete "${event.title}"? Guests get told it's cancelled and lose access, and the chat and photos will be deleted. This can't be undone.`,
      'Delete',
      true,
    );
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteEvent(id);
    } catch (error) {
      setDeleting(false);
      showAlert('Could not delete event', friendlyError(error));
      return;
    }
    await deleteEventPhotos([event.cover_image, ...(event.venue_images ?? [])]);
    router.replace('/(tabs)/home');
  };

  const value = (text: string) => <Text style={theme.type.bodySecondary}>{text}</Text>;
  const when = eventWhen(event);

  return (
    <TabScreen withTabBar={false} contentContainerStyle={styles.content}>
      {/* TitleBar brings its own side padding, and so does this page */}
      <View style={styles.titleBar}><TitleBar title="Manage" onBack={goBack} /></View>

      <ListGroup>
        <ListRow
          leading={<EventThumb title={event.title} theme={event.theme} imageUrl={event.cover_image} />}
          title={event.title}
          titleLines={2}
          subtitle={when}
          trailing={value('Edit')}
          chevron
          onPress={() => router.push(`/event/edit/${id}`)}
          accessibilityLabel={`Edit details of ${event.title}, ${when}`}
        />
      </ListGroup>

      <Text style={theme.type.label}>Who can get in</Text>
      <ListGroup>
        <ListRow title="Guest limit" trailing={value(event.max_guests == null ? 'None' : String(event.max_guests))} chevron
          accessibilityLabel={`Guest limit, ${event.max_guests ?? 'none'}`} onPress={() => openNumber('limit', event.max_guests)} />
        {invite && (
          <ListRow title="Invite link expires" trailing={value(expiry)} chevron accessibilityLabel={`Invite link expires, ${expiry}`} onPress={() => setEditing('expiry')} />
        )}
        {invite && (
          <ListRow title="Link uses" trailing={value(invite.max_uses == null ? 'No limit' : String(invite.max_uses))} chevron
            accessibilityLabel={`Link uses, ${invite.max_uses ?? 'no limit'}`} onPress={() => openNumber('uses', invite.max_uses)} />
        )}
        {invite && (
          <ListRow title="Approve new people" trailing={<Switch value={invite.requires_approval} accessibilityLabel="Approve new people" onValueChange={(v) => saveLink({ requires_approval: v })} />} />
        )}
        <ListRow title="Guests can share the link" trailing={<Switch value={event.allow_guest_invites} accessibilityLabel="Guests can share the link" onValueChange={(v) => saveEvent({ allow_guest_invites: v })} />} />
      </ListGroup>
      {invite && !event.allow_guest_invites && !invite.requires_approval && invite.max_uses == null && !invite.expires_at && (
        <Text style={theme.type.caption}>Anyone you send the link to can still forward it.</Text>
      )}

      <Text style={theme.type.label}>Money</Text>
      <ListGroup>
        <ListRow
          title="Collect money before booking"
          titleLines={2}
          trailing={value(collection ? statusChip(collection.status, theme).label : 'Off')}
          chevron
          onPress={() => (collection && collection.status !== 'cancelled' ? router.push(`/collect/${collection.id}`) : setAsking(true))}
        />
      </ListGroup>

      <Text style={theme.type.label}>Danger</Text>
      <ListGroup>
        <ListRow title={<Text style={styles.danger}>{deleting ? 'Deleting…' : 'Delete event'}</Text>} onPress={deleting ? undefined : remove} accessibilityLabel="Delete event" />
      </ListGroup>
      <Text style={theme.type.caption}>Events with money owed can&apos;t be deleted until it&apos;s settled.</Text>

      <AskSheet eventId={id} visible={asking} prefill={asking ? BEFORE : undefined} onClose={() => setAsking(false)} onDone={load} />
      <Sheet
        visible={editing === 'limit' || editing === 'uses'}
        onClose={() => setEditing(null)}
        title={editing === 'uses' ? 'Link uses' : 'Guest limit'}
        footer={<Button title="Save" disabled={!valid} onPress={saveNumber} />}
      >
        <TextField
          label={editing === 'uses' ? 'Times the link can be used' : "Most people who can say I'm in"}
          value={draft}
          onChangeText={setDraft}
          placeholder="No limit"
          keyboardType="number-pad"
          onSubmitEditing={saveNumber}
          hint={!valid ? `Use a whole number from 1 to ${max.toLocaleString('en')}, or leave it empty.`
            : editing === 'limit' ? "Once it's reached the event is full. Maybe doesn't count."
              : `${invite?.uses === 1 ? '1 person has' : `${invite?.uses ?? 0} people have`} joined with the link so far.`}
        />
      </Sheet>
      <Sheet visible={editing === 'expiry'} onClose={() => setEditing(null)} title="Invite link expires">
        <ListGroup tone="alt">
          <ListRow title="Never" onPress={() => pickExpiry(null)} />
          <ListRow title="At the start" onPress={() => pickExpiry(new Date(event.date).toISOString())} />
          <ListRow title="In 7 days" onPress={() => pickExpiry(new Date(Date.now() + 7 * 24 * 3600_000).toISOString())} />
        </ListGroup>
      </Sheet>
    </TabScreen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Space.xl, backgroundColor: t.colors.background },
  content: { paddingHorizontal: Space.lg, paddingBottom: Space.xxxl, gap: Space.md },
  titleBar: { marginHorizontal: -Space.lg },
  danger: { ...t.type.value, fontFamily: t.type.sectionHeading.fontFamily, color: t.colors.dangerText },
}));
