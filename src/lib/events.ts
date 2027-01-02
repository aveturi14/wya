import { supabase } from '@/lib/supabase';
import { Event, RsvpStatus } from '@/lib/types';
import { format, isSameDay } from 'date-fns';

/**
 * Every events column the app may select directly. `address` isn't one of them:
 * the database hides it on pledge events until a guest commits, so it comes
 * from get_event_addresses (see withAddresses). `select('*')` on events fails.
 * `latitude` and `longitude` are closed for the same reason (20261229000800).
 * `contact_numbers` too: hidden from declined guests, from get_event_contacts (20261230000100).
 * Keep in sync with the column grants (20261012000200_address_gating.sql and later ones, e.g. max_guests in 8.1).
 * `invite_note` (20261213120000) is left out on purpose: only Edit reads it, and adding it here would break
 * every event read on a database that doesn't have that migration yet. Move it in once every database has it.
 */
// One literal (not concatenated) so supabase-js can still type the selected rows
export const EVENT_COLUMNS =
  'id, host_id, title, description, date, end_date, venue_name, dress_code, notes, cover_image, venue_images, created_at, allow_guest_invites, theme, deposit_mode, deposit_cents, cutoff_hours, max_guests, kind, poster_line, stickers' as const;

const CLOSES_AFTER_MS = 6 * 60 * 60 * 1000;

/** Over: past its end, or 6 hours after the start without one. Never while the time is still open. Same rule as the database (rsvp_answer_closes). */
export const isEventOver = (e: Pick<Event, 'kind' | 'date' | 'end_date'>, now = Date.now()) =>
  e.kind !== 'open' && now > (e.end_date ? new Date(e.end_date).getTime() : new Date(e.date).getTime() + CLOSES_AFTER_MS);

/** An answer that can't change: any once the event is over, and Going from the start, so nobody backs out of sharing the cost (EVT-E24). */
export const isAnswerFixed = (e: Pick<Event, 'kind' | 'date' | 'end_date'>, status: RsvpStatus, now = Date.now()) =>
  status === 'yes' ? isEventOver(e, now) || (e.kind !== 'open' && now >= new Date(e.date).getTime())
    : (status === 'maybe' || status === 'no') && isEventOver(e, now);

/** A new date worth asking about: another day, or a start an hour or more away (#581). */
export const isNewDate = (from: Date, to: Date) => !isSameDay(from, to) || Math.abs(to.getTime() - from.getTime()) >= 60 * 60 * 1000;

/** "Sat 20 Feb", or "9:30 PM" when only the time moved. */
export const movedTo = (from: Date, to: Date) => format(to, isSameDay(from, to) ? 'h:mm a' : 'EEE d MMM');

/** The date you said yes or maybe to, while "Still coming?" waits for an answer (#581). Null when there's nothing to ask. */
export const askedFrom = (e: Pick<Event, 'kind' | 'date'>, r: { status?: string; answered_for?: string | null } | null | undefined, now = Date.now()) =>
  r?.answered_for && (r.status === 'yes' || r.status === 'maybe') && e.kind !== 'open' && new Date(e.date).getTime() > now
    && isNewDate(new Date(r.answered_for), new Date(e.date)) ? new Date(r.answered_for) : null;

/** Who still has to answer a new date, and how many have (#581). For the host, from the event's RSVP rows. */
export function newDateAnswers(e: Pick<Event, 'kind' | 'date'>, rows: { user_id: string; status: string; answered_for: string | null; reanswered_for: string | null }[], now = Date.now()) {
  const waiting = rows.filter((r) => askedFrom(e, r, now)).map((r) => r.user_id);
  const answered = rows.filter((r) => !waiting.includes(r.user_id) && r.reanswered_for && !isNewDate(new Date(r.reanswered_for), new Date(e.date))).length;
  return { waiting, answered };
}

/** Fills in `address` and `contact_numbers` where the caller may see them; null means hidden (or unread). */
export async function withAddresses<T extends Omit<Event, 'address' | 'contact_numbers'>>(events: T[]): Promise<(T & Pick<Event, 'address' | 'contact_numbers'>)[]> {
  if (events.length === 0) return [];
  const args = { p_event_ids: events.map((e) => e.id) };
  const [addresses, contacts] = await Promise.all([supabase.rpc('get_event_addresses', args), supabase.rpc('get_event_contacts', args)]);
  const address = new Map<string, string>((addresses.data ?? []).map((r: { event_id: string; address: string }) => [r.event_id, r.address]));
  const numbers = new Map<string, string[]>((contacts.data ?? []).map((r: { event_id: string; contact_numbers: string[] }) => [r.event_id, r.contact_numbers]));
  return events.map((e) => ({ ...e, address: address.get(e.id) ?? null, contact_numbers: numbers.get(e.id) ?? null }));
}
