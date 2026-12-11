// Synthetic event, RSVP and guest fixtures for the event page tests (#266). No real people.
import type { Guest } from '@/components/GuestList';
import type { ChatMessage, Event, Profile, Rsvp } from '@/lib/types';

export const hour = 3_600_000;
export const inHours = (h: number) => new Date(Date.now() + h * hour).toISOString();

export const host: Profile = { id: 'u-host', full_name: 'Hannah Host', avatar_url: null, phone: null, created_at: '2026-01-01T00:00:00Z' };

export const makeEvent = (over: Partial<Event> = {}): Event => ({
  id: 'e1', host_id: 'u-host', title: 'Sunday dinner', description: null, date: inHours(72), end_date: null,
  venue_name: 'The Corner Pub', address: '1 Test St', latitude: null, longitude: null, dress_code: null, notes: null,
  cover_image: null, venue_images: [], contact_numbers: [], allow_guest_invites: true, theme: 'sunset',
  deposit_mode: 'none', deposit_cents: 0, cutoff_hours: 24, max_guests: null, kind: 'fixed', poster_line: null,
  stickers: [], created_at: '2026-01-01T00:00:00Z', ...over,
});

export const makeRsvp = (over: Partial<Rsvp> = {}): Rsvp => ({
  id: 'r1', event_id: 'e1', user_id: 'u-gary', status: 'invited', additional_details: null,
  created_at: '2026-01-01T00:00:00Z', pledge_cents: null, attended: null, checked_in_at: null, ...over,
});

export const makeGuest = (id: string, name: string, status: Guest['status'], over: Partial<Guest> = {}): Guest => ({
  user_id: id, full_name: name, avatar_url: null, status, additional_details: null, ...over,
});

export const makeMessage = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'm1', event_id: 'e1', user_id: 'u-gary', kind: 'text', content: 'See you there', image_path: null, data: null,
  created_at: '2026-12-10T10:00:00Z',
  profile: { id: 'u-gary', full_name: 'Gary Guest', avatar_url: null, phone: null, created_at: '2026-01-01T00:00:00Z' }, ...over,
});
