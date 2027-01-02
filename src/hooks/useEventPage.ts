import { Guest } from '@/components/GuestList';
import { useAuth } from '@/hooks/useAuth';
import { showAlert } from '@/lib/alert';
import { CollectionStatus } from '@/lib/collections';
import { EVENT_COLUMNS, newDateAnswers, withAddresses } from '@/lib/events';
import { haptics } from '@/lib/haptics';
import { freshChannel } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import { Event, Profile, PROFILE_COLUMNS, Rsvp, RsvpStatus } from '@/lib/types';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

/** What the event page shows: the event, its host, your RSVP, the guests, the invite code and the latest collection. */
export function useEventPage(id: string) {
  const { user } = useAuth();
  const [event, setEvent] = useState<Event | null>(null);
  const [host, setHost] = useState<Profile | null>(null);
  const [rsvp, setRsvp] = useState<Rsvp | null>(null);
  const [guests, setGuests] = useState<Guest[]>([]);
  // Host only: who has answered a new date (#581)
  const [newDate, setNewDate] = useState<ReturnType<typeof newDateAnswers> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  // Null when this user may not share the invite (guest, and the host turned re-sharing off)
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  // The event's latest collection (stage 1.1)
  const [collection, setCollection] = useState<{ id: string; status: CollectionStatus } | null>(null);
  // Bumped each time the page regains focus (e.g. back from the pay page), so money reloads
  const [focusTick, setFocusTick] = useState(0);

  const reload = useCallback(async () => {
    // Logged-out visitors are redirected to Welcome by the root layout; don't query in the meantime
    if (!user) return;
    const [{ data, error: eventError }, { data: guestList }, rsvpRes, { data: code }] = await Promise.all([
      supabase.from('events').select(EVENT_COLUMNS).eq('id', id).maybeSingle(),
      supabase.rpc('get_guest_list', { p_event_id: id }),
      supabase.from('rsvps').select('*').eq('event_id', id).eq('user_id', user.id).maybeSingle(),
      supabase.rpc('get_invite_code', { p_event_id: id }),
    ]);
    // A failed read must not look like "Event not found" (EVT-E18)
    setLoadError(eventError ?? rsvpRes.error ?? null);

    if (data) {
      // Fetched after the RSVP lookups above, so a status change is reflected straight away
      const [withAddress] = await withAddresses([data as Omit<Event, 'address' | 'contact_numbers'>]);
      setEvent(withAddress);
      supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', data.host_id).maybeSingle().then(({ data: hostData }) => {
        if (hostData) setHost({ ...hostData, phone: null });
      });
    }
    if (data?.host_id === user.id) {
      const { data: rows } = await supabase.from('rsvps').select('user_id, status, answered_for, reanswered_for').eq('event_id', id);
      setNewDate(newDateAnswers(data as Pick<Event, 'kind' | 'date'>, rows ?? []));
    }
    setInviteCode(code ?? null);
    // Cleared when there's no row: a declined request is deleted
    if (!rsvpRes.error) setRsvp(rsvpRes.data as Rsvp | null);
    setGuests((guestList ?? []) as Guest[]);
    setLoading(false);
  }, [id, user]);

  const reloadCollection = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('collections').select('id, status').eq('event_id', id)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    setCollection((data as { id: string; status: CollectionStatus } | null) ?? null);
  }, [id, user]);

  // Refetch whenever the screen comes back into focus, e.g. after editing the event
  useFocusEffect(useCallback(() => { reload(); reloadCollection(); setFocusTick((n) => n + 1); }, [reload, reloadCollection]));

  // Someone starts (or closes) a collection on this event while you're looking
  useEffect(() => {
    if (!user) return;
    const channel = freshChannel(`collections:${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collections', filter: `event_id=eq.${id}` }, () => reloadCollection())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, user, reloadCollection]);

  /** Guests get their RSVP row when they accept the invite, so answering is always an update. True once saved. */
  const answer = async (status: RsvpStatus, note = rsvp?.additional_details ?? '') => {
    if (!rsvp || !event || !status || status === 'invited') return false;
    const { data, error } = await supabase
      .from('rsvps')
      .update({ status, additional_details: note })
      .eq('id', rsvp.id)
      .select()
      .single();
    if (error) {
      if (error.hint === 'event_full') {
        showAlert('This event is full', `${host?.full_name?.split(' ')[0] ?? 'The host'} has a guest limit, and it's been reached. You can still say Maybe.`);
        reload();
      } else showAlert('Could not update RSVP', error.message);
      return false;
    }
    if (status === 'yes' && rsvp.status !== 'yes') haptics.success();
    setRsvp(data as Rsvp);
    reload();
    return true;
  };

  // Who you are here, shared by the event page and the desktop Chats pane so they can't disagree
  const isHost = !!event && event.host_id === user?.id;
  const isGoing = isHost || (rsvp?.status === 'yes' && rsvp.attended !== false);
  const canChat = isHost || rsvp?.status === 'yes' || rsvp?.status === 'maybe';
  // First names for poll voters and open-event answers: the host, plus Going/Maybe guests
  const nameOf = (who: string | null) => {
    if (!who) return null;
    const full = who === event?.host_id ? host?.full_name : guests.find((g) => g.user_id === who)?.full_name;
    return full?.split(' ')[0] ?? null;
  };

  return { user, event, host, rsvp, guests, newDate, loading, loadError, inviteCode, collection, focusTick, reload, reloadCollection, answer, isHost, isGoing, canChat, nameOf };
}
