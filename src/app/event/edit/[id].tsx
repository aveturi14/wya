import EventForm, { EventFormValues } from '@/components/EventForm';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Screen from '@/components/ui/Screen';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTheme } from '@/hooks/useTheme';
import { deleteEventPhotos } from '@/lib/eventPhotos';
import { confirmAction } from '@/lib/alert';
import { EVENT_COLUMNS, isNewDate, movedTo, withAddresses } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { Event } from '@/lib/types';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const [event, setEvent] = useState<(Event & Pick<EventFormValues, 'invite_note'>) | null>(null);
  const [loading, setLoading] = useState(true);
  usePageTitle(event ? `Edit ${event.title}` : 'Edit event');

  // A swipe-back would skip "Discard changes?", so it is off while there are some. The swipe
  // belongs to the stack around /event when this is the first screen there, so set both.
  const navigation = useNavigation();
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const swipe = (gestureEnabled: boolean) => [navigation, navigation.getParent()].forEach((n) => n?.setOptions({ gestureEnabled }));
    swipe(false);
    return () => swipe(true);
  }, [navigation, dirty]);

  useEffect(() => {
    supabase.from('events').select(`${EVENT_COLUMNS}, invite_note`).eq('id', id).maybeSingle().then(async ({ data }) => {
      // Only the host can edit, and the host always gets the address back
      setEvent(data ? (await withAddresses([data as Omit<NonNullable<typeof event>, 'address' | 'contact_numbers'>]))[0] : null);
      setLoading(false);
    });
  }, [id]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace(`/event/${id}`));

  // A new date tells everyone, so the host hears that first (#581)
  const confirmDate = async (to: Date) => {
    if (!event || event.kind === 'open') return true; // an open event's times live on its page
    const from = new Date(event.date);
    if (!isNewDate(from, to)) return true;
    const { data: guests } = await supabase.rpc('get_guest_list', { p_event_id: id });
    const told = guests?.filter((g) => g.user_id !== event.host_id && g.status !== 'requested').length;
    const asked = guests?.filter((g) => g.user_id !== event.host_id && (g.status === 'yes' || g.status === 'maybe')).length;
    if (told === 0) return true;
    const who = told === undefined ? 'Everyone invited gets' : told === 1 ? '1 person gets' : `${told} people get`;
    const ask = asked === 0 ? '' : `${asked === undefined ? 'Anyone who said in or maybe is' : asked === 1 ? 'The 1 who said in or maybe is' : `The ${asked} who said in or maybe are`} asked if they can still come. `;
    return confirmAction(`Move it to ${movedTo(from, to)}?`, `${who} told. ${ask}Nobody is taken off.`, 'Move it');
  };

  const save = async (values: EventFormValues, removedPhotoUrls: string[], { releasePledges }: { releasePledges: boolean }) => {
    // update_event also writes the link's settings, so send back what Manage last saved
    const { data: link, error: linkError } = await supabase.from('event_invites').select('expires_at, max_uses, requires_approval').eq('event_id', id).maybeSingle();
    if (linkError) throw linkError;
    // Numbers we couldn't read (a database that's behind) mustn't be saved as none
    const unread = !event?.contact_numbers && !values.contact_numbers?.length;
    // The email gives the new date as the host sees it. Not a column: update_event passes it on (20270104000000)
    const moved = !!event && new Date(values.date).getTime() !== new Date(event.date).getTime();
    const sent = { ...values, ...(moved && { time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone }) };
    const { error } = await supabase.rpc('update_event', {
      p_event_id: id,
      p_event: unread ? { ...sent, contact_numbers: undefined } : sent,
      p_link: link ?? { expires_at: null, max_uses: null, requires_approval: false },
      p_release_pledges: releasePledges,
    });
    if (error) throw error;
    await deleteEventPhotos(removedPhotoUrls);
    goBack();
  };

  if (loading) return <Screen style={{ justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator color={theme.colors.textSecondary} size="large" /></Screen>;

  // Only the host gets here through the app; anyone else sees a dead end
  if (!event || event.host_id !== user?.id) return (
    <Screen style={{ justifyContent: 'center' }}>
      <EmptyState icon="eye-off-outline" title="Event not found" action={<Button title="Go home" onPress={() => router.replace('/(tabs)/home')} />} />
    </Screen>
  );

  return (
    <EventForm
      heading="Edit event"
      subheading={event.title}
      submitLabel="Save changes"
      initial={event}
      onBack={goBack}
      onDirtyChange={setDirty}
      confirmDate={confirmDate}
      onSubmit={save}
    />
  );
}
