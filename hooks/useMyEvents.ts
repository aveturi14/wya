import { useAuth } from '@/hooks/useAuth';
import { EVENT_COLUMNS, withAddresses } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { Event } from '@/lib/types';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export type MyEvent = Event & { role: 'host' | 'attending' | 'invited'; rsvpStatus?: string };

export type OpenBill = {
  receipt_id: string; event_id: string; event_title: string; description: string; payer_name: string | null;
  total_cents: number; share_cents: number | null; claimed: boolean;
};

/** The events you host or were invited to (Home and Past events), and the bills waiting on you. */
export function useMyEvents() {
  const { user } = useAuth();
  const [events, setEvents] = useState<MyEvent[]>([]);
  // Bills waiting for you to tick what you had (8.18)
  const [openBills, setOpenBills] = useState<OpenBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const reload = useCallback(async () => {
    if (!user) return;
    const [hostedRes, rsvpRes, billsRes] = await Promise.all([
      // Hidden events behind standalone collections (1.1b) aren't events to anyone
      supabase.from('events').select(EVENT_COLUMNS).eq('host_id', user.id).neq('kind', 'collection'),
      supabase.from('rsvps').select(`*, event:events(${EVENT_COLUMNS})`).eq('user_id', user.id),
      supabase.rpc('get_my_open_receipts'),
    ]);
    // A failed read must not look like "nothing planned" (HOME-E4)
    const failed = hostedRes.error ?? rsvpRes.error;
    if (failed) { setError(failed); setLoading(false); return; }
    setError(null);
    setOpenBills((billsRes.data ?? []) as OpenBill[]);
    type Row = Omit<MyEvent, 'address'>;
    const hosted: Row[] = (hostedRes.data ?? []).map((e) => ({ ...(e as Omit<Event, 'address'>), role: 'host' }));
    const rsvped: Row[] = (rsvpRes.data ?? [])
      .filter((r: any) => r.event && r.event.host_id !== user.id)
      .map((r: any) => ({ ...r.event, role: r.status === 'yes' ? 'attending' : 'invited', rsvpStatus: r.status }));
    const unique = [...hosted, ...rsvped].filter((e, i, arr) => arr.findIndex((x) => x.id === e.id) === i);

    setEvents(await withAddresses(unique));
    setLoading(false);
  }, [user]);

  // Refresh on focus so events created or joined elsewhere show up right away
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  return { events, openBills, loading, error, reload };
}

/** Events that have started, newest first. */
export function pastEvents(events: MyEvent[], now = new Date()) {
  return events.filter((e) => new Date(e.date) < now).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
