import EventForm, { EventFormValues } from '@/components/EventForm';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Screen from '@/components/ui/Screen';
import { useAuth } from '@/hooks/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTheme } from '@/hooks/useTheme';
import { deleteEventPhotos } from '@/lib/eventPhotos';
import { EVENT_COLUMNS, withAddresses } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { Event } from '@/lib/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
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

  useEffect(() => {
    supabase.from('events').select(`${EVENT_COLUMNS}, invite_note`).eq('id', id).maybeSingle().then(async ({ data }) => {
      // Only the host can edit, and the host always gets the address back
      setEvent(data ? (await withAddresses([data as Omit<NonNullable<typeof event>, 'address' | 'contact_numbers'>]))[0] : null);
      setLoading(false);
    });
  }, [id]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace(`/event/${id}`));

  const save = async (values: EventFormValues, removedPhotoUrls: string[], { releasePledges }: { releasePledges: boolean }) => {
    // update_event also writes the link's settings, so send back what Manage last saved
    const { data: link, error: linkError } = await supabase.from('event_invites').select('expires_at, max_uses, requires_approval').eq('event_id', id).maybeSingle();
    if (linkError) throw linkError;
    // Numbers we couldn't read (a database that's behind) mustn't be saved as none
    const unread = !event?.contact_numbers && !values.contact_numbers?.length;
    const { error } = await supabase.rpc('update_event', {
      p_event_id: id,
      p_event: unread ? { ...values, contact_numbers: undefined } : values,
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
      onSubmit={save}
    />
  );
}
