import { askedFrom, EVENT_COLUMNS, withAddresses } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { Event } from '@/lib/types';
import { format } from 'date-fns';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAuth } from './useAuth';

export type EventWithRole = Event & { role: 'host' | 'attending' | 'invited'; rsvpStatus?: string; answeredFor?: string | null };

/** The events you host or have an RSVP on, for Home and All events. Reloads each time the page gets focus. */
export function useMyEvents() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventWithRole[]>([]);
  // Events you're waiting to be let into: only the id, the database hides the rest
  const [asked, setAsked] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    if (!user) return;
    const [hostedRes, rsvpRes] = await Promise.all([
      // Hidden events behind standalone collections (1.1b) aren't events to anyone
      supabase.from('events').select(EVENT_COLUMNS).eq('host_id', user.id).neq('kind', 'collection'),
      supabase.from('rsvps').select(`*, event:events(${EVENT_COLUMNS})`).eq('user_id', user.id),
    ]);
    // A failed read must not look like "nothing planned" (HOME-E4)
    const failed = hostedRes.error ?? rsvpRes.error;
    if (failed) { setLoadError(failed); setLoading(false); setRefreshing(false); return; }
    setLoadError(null);
    type Row = Omit<EventWithRole, 'address' | 'contact_numbers'>;
    const hosted: Row[] = (hostedRes.data ?? []).map((e) => ({ ...(e as Omit<Event, 'address' | 'contact_numbers'>), role: 'host' }));
    const rsvped: Row[] = (rsvpRes.data ?? [])
      .filter((r: any) => r.event && r.event.host_id !== user.id)
      .map((r: any) => ({ ...r.event, role: r.status === 'yes' ? 'attending' : 'invited', rsvpStatus: r.status, answeredFor: r.answered_for }));
    const unique = [...hosted, ...rsvped].filter((e, i, arr) => arr.findIndex((x) => x.id === e.id) === i);

    setAsked((rsvpRes.data ?? []).filter((r: any) => !r.event && r.status === 'requested').map((r: any) => r.event_id));
    setEvents(await withAddresses(unique));
    setLoading(false);
    setRefreshing(false);
  }, [user]);

  // Events created or joined elsewhere show up right away
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  const refresh = () => { setRefreshing(true); reload(); };

  return { events, asked, loading, loadError, refreshing, refresh, reload };
}

/** Split at now: coming up soonest first, past newest first. An open event has no set time, so it's never past (#308). */
export function splitByNow(events: EventWithRole[]) {
  const now = Date.now();
  const time = (e: EventWithRole) => new Date(e.date).getTime();
  const isPast = (e: EventWithRole) => e.kind !== 'open' && time(e) < now;
  return {
    upcoming: events.filter((e) => !isPast(e)).sort((a, b) => time(a) - time(b)),
    past: events.filter(isPast).sort((a, b) => time(b) - time(a)),
  };
}

/** The date you'd said yes or maybe to, while "Still coming?" waits for an answer (#581). */
export const movedFrom = (e: EventWithRole) => askedFrom(e, { status: e.rsvpStatus, answered_for: e.answeredFor });

// Where you stand with an event, in a few words
export function standing(e: EventWithRole) {
  if (e.role === 'host') return 'Hosting';
  if (movedFrom(e)) return 'New date';
  return { yes: "You're in", maybe: 'Maybe', no: "Can't go", requested: 'Asked to join' }[e.rsvpStatus ?? ''] ?? 'Invited';
}

// "Sat 9 Jan · 8 PM", or "Time TBD" while an open event is still picking a time
export function when(e: Pick<Event, 'date' | 'kind'>) {
  if (e.kind === 'open') return 'Time TBD';
  const d = new Date(e.date);
  return format(d, d.getMinutes() ? 'EEE d MMM · h:mm a' : 'EEE d MMM · h a');
}
