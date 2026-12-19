import ItsLive from '@/components/create/ItsLive';
import EventForm, { EventFormValues, InviteLinkValues } from '@/components/EventForm';
import { StoredTheme } from '@/constants/eventThemes';
import { usePageTitle } from '@/hooks/usePageTitle';
import { supabase } from '@/lib/supabase';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

// What It's live (H3) draws: the saved event, until the host moves on
type Live = { id: string; title: string; theme: StoredTheme; imageUrl: string | null; accent: string | null; date: string; open: boolean; place: string | null };

export default function CreateScreen() {
  const router = useRouter();
  usePageTitle('Plan something');
  // Changing the key remounts the form, so it starts fresh after each event
  const [formKey, setFormKey] = useState(0);
  const [eventId, setEventId] = useState(() => Crypto.randomUUID());
  const [live, setLive] = useState<Live | null>(null);
  // Read when the tab loses focus, where the state above would be stale
  const showingLive = useRef(false);

  const fresh = useCallback(() => {
    showingLive.current = false;
    setLive(null);
    setEventId(Crypto.randomUUID());
    setFormKey((k) => k + 1);
  }, []);

  // Leaving the tab after an event was made (to another tab, or on to the event) puts a blank
  // form back, so the + tab starts the next event. A half-typed draft is left alone.
  useFocusEffect(useCallback(() => () => { if (showingLive.current) fresh(); }, [fresh]));

  const create = async (values: EventFormValues, _removed: string[], { inviteLink, slots }: { inviteLink: InviteLinkValues; slots: string[] | null }) => {
    // One transaction; the same id on a retry means there's never a second event (#44)
    const limited = inviteLink.expiresAt || inviteLink.maxUses != null || inviteLink.requiresApproval;
    const { error } = await supabase.rpc('create_event', {
      p_event: { ...values, id: eventId },
      p_link: limited ? { expires_at: inviteLink.expiresAt, max_uses: inviteLink.maxUses, requires_approval: inviteLink.requiresApproval } : null,
      p_slots: slots?.map((starts_at) => ({ starts_at })) ?? null,
    });
    if (error) throw error;
    // Creating ends on the event itself, with sending as the one job left
    showingLive.current = true;
    setLive({
      id: eventId, title: values.title, theme: values.theme as StoredTheme, imageUrl: values.cover_image, accent: values.poster_line,
      date: values.date, open: values.kind === 'open', place: values.venue_name,
    });
  };

  // Go to the event: a fresh form for next time, then the event
  const finish = () => {
    if (!live) return;
    const id = live.id;
    fresh();
    router.push(`/event/${id}`);
  };

  if (live) return <ItsLive eventId={live.id} {...live} onDone={finish} />;

  return (
    <EventForm
      key={formKey}
      heading="Plan something"
      submitLabel="Create event"
      onSubmit={create}
      onCancel={() => { fresh(); router.replace('/(tabs)/home'); }}
    />
  );
}
