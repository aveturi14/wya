// Synthetic, typed fixtures shared by the component tests. Made-up people and amounts only (the repo is public).
import type { Guest } from '@/components/GuestList';
import type { Album, Photo } from '@/lib/album';
import type { Collection } from '@/lib/collections';
import type { Due } from '@/lib/dues';
import type { Obligation } from '@/lib/pledges';
import type { Receipt, ReceiptLine, ReceiptPerson, SplitRow } from '@/lib/receipts';
import type { ChatMessage, Event, Profile, Rsvp } from '@/lib/types';

// The seed cast: Hannah hosts and pays, Gary and Jo are guests
export const HANNAH = 'u-hannah';
export const GARY = 'u-gary';
export const JO = 'u-jo';
export const SAM = 'u-sam';

export const CREATED = '2026-12-01T09:30:00Z';

export function chatMessage(over: Partial<ChatMessage> = {}): ChatMessage {
  return { id: 'm1', event_id: 'e1', user_id: HANNAH, kind: 'text', content: null, image_path: null, data: null, created_at: CREATED, ...over };
}

/** One row of get_split: Hannah paid $90, split three ways. */
export function splitRow(over: Partial<SplitRow> = {}): SplitRow {
  return {
    user_id: GARY, name: 'Gary Guest', share_cents: 3000, status: 'owed', is_payer: false, obligation_id: 'o-gary',
    description: 'Dinner', total_cents: 9000, split_status: 'open', paid_via: null, ...over,
  };
}
// get_split gives the payer's own row status 'payer' (20261210074600_split_shows_confirmed.sql)
export const payerRow = (over: Partial<SplitRow> = {}) =>
  splitRow({ user_id: HANNAH, name: 'Hannah Host', is_payer: true, status: 'payer', obligation_id: null, ...over });

export function obligation(over: Partial<Obligation> = {}): Obligation {
  return {
    id: 'o1', event_id: 'e1', event_title: 'Seed Dinner Party', event_theme: 'sunset', event_date: CREATED,
    role: 'guest', other_user_id: HANNAH, other_name: 'Hannah Host', amount_cents: 3000, currency: 'AUD',
    reason: 'shared_cost', status: 'owed', reference: 'WYA-ABC123', excuse: null, excuse_declined: false,
    created_at: CREATED, paid_at: null, kind: 'split', split_id: 's1', description: 'Dinner', paid_via: null,
    confirmed_at: null, ...over,
  };
}

export function due(over: Partial<Due> = {}): Due {
  return {
    key: 'd1', kind: 'split', direction: 'owe', state: 'owed', amount_cents: 3000, other_id: HANNAH,
    other_name: 'Hannah Host', other_avatar: null, description: 'Dinner', merchant: null, event_id: 'e1',
    event_title: 'Seed Dinner Party', event_date: CREATED, venue_name: 'Corner Bistro', obligation_id: 'o1',
    receipt_id: null, split_id: 's1', created_at: CREATED, split_people: 3, ...over,
  };
}

export function collection(over: Partial<Collection> = {}): Collection {
  return {
    id: 'c1', event_id: 'e1', can_open_event: true, standalone: false, link_code: null, link_enabled: false,
    event_title: 'Seed Dinner Party', event_date: CREATED, event_theme: 'sunset', organiser_id: HANNAH,
    organiser_name: 'Hannah Host', organiser_avatar: null, title: 'Karting', merchant_note: null,
    per_person_cents: 6000, min_people: 4, max_people: 8, target_cents: 24000, deadline: '2026-12-20T09:00:00Z',
    status: 'open', funded_at: null, booked_at: null, closed_at: null, go_ahead_short: false, created_at: CREATED,
    is_organiser: false, can_join: false,
    counts: { joined: 0, claimed: 0, confirmed: 0, claimed_cents: 0, confirmed_cents: 0, to_confirm: 0, refunds_due: 0, requests: 0 },
    people: [], requests: [], my_request: null, my_obligation_id: null, my_state: null, my_refund_refused: false, my_refund_closed: false, my_reference: null,
    ...over,
  };
}
export const counts = (over: Partial<Collection['counts']>): Collection['counts'] => ({ ...collection().counts, ...over });

export function line(over: Partial<ReceiptLine> = {}): ReceiptLine {
  return { id: 'l1', position: 1, name: 'Pizza', quantity: 1, amount_cents: 2400, kind: 'item', rate_bp: null, flagged: false, claimers: [], ...over };
}

export function person(over: Partial<ReceiptPerson> = {}): ReceiptPerson {
  return { user_id: GARY, name: 'Gary Guest', avatar_url: null, is_payer: false, food_cents: 0, adjust_cents: 0, share_cents: 0, claimed: false, confirmed: false, ...over };
}

/** A bill Hannah paid, being claimed by Gary and Jo. */
export function receipt(over: Partial<Receipt> = {}): Receipt {
  return {
    id: 'r1', event_id: 'e1', event_title: 'Seed Dinner Party', payer_id: HANNAH, payer_name: 'Hannah Host', is_payer: false,
    description: 'Pizza night', merchant: 'Slice Bar', status: 'claiming', scan_source: 'manual', image_path: null,
    total_cents: 5000, printed_subtotal_cents: null, gst_included_cents: null, items_cents: 5000, claimed_cents: 2400,
    split_id: null, updated_at: CREATED,
    lines: [line(), line({ id: 'l2', position: 2, name: 'Beers', quantity: 2, amount_cents: 2600 })],
    people: [
      person({ user_id: HANNAH, name: 'Hannah Host', is_payer: true }),
      person({ user_id: GARY, name: 'Gary Guest' }),
      person({ user_id: JO, name: 'Jo Joiner' }),
    ],
    blockers: [], split: null, ...over,
  };
}

// Events, RSVPs, guests and messages for the event page tests
export const hour = 3_600_000;
export const inHours = (h: number) => new Date(Date.now() + h * hour).toISOString();

export const host: Profile = { id: 'u-host', full_name: 'Hannah Host', avatar_url: null, phone: null, created_at: '2026-01-01T00:00:00Z' };

export const makeEvent = (over: Partial<Event> = {}): Event => ({
  id: 'e1', host_id: 'u-host', title: 'Sunday dinner', description: null, date: inHours(72), end_date: null,
  venue_name: 'The Corner Pub', address: '1 Test St', dress_code: null, notes: null,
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

// Album, a three-wine bill and a collection debt for the photos, receipts and PayID tests
export const photo: Photo = { id: 'photo-1', user_id: 'guest', path: 'event/guest/photo-1.jpg', thumb_path: 'event/guest/photo-1_thumb.jpg', width: 800, height: 600, created_at: '2026-12-11T10:00:00Z', uploader_name: 'Ava Guest', uploader_avatar: null };
export const album: Album = { photos: [photo], can_add: true, is_host: false, my_count: 1, per_person: 30, per_event: 300, opens_at: '2020-01-01T00:00:00Z', closes_at: '2099-01-01T00:00:00Z' };
export const urls = { [photo.path]: 'https://example.test/full.jpg', [photo.thumb_path]: 'https://example.test/thumb.jpg' };
export const wineReceipt: Receipt = receipt({
  id: 'receipt-1', event_id: 'event-1', event_title: 'Dinner', payer_id: 'payer', payer_name: 'Ava Payer', is_payer: false,
  description: 'Dinner', merchant: null, status: 'claiming', scan_source: 'manual', image_path: null, total_cents: 3300,
  printed_subtotal_cents: 3000, gst_included_cents: null, items_cents: 3000, claimed_cents: 3000, split_id: null,
  updated_at: '2026-12-11T10:00:00Z', blockers: [], split: null,
  lines: [
    { id: 'wine', position: 0, name: 'Wine', quantity: 3, amount_cents: 3000, kind: 'item', rate_bp: null, flagged: false, claimers: ['guest', 'payer'], claims: [{ user_id: 'guest', units: 1 }, { user_id: 'payer', units: 2 }], units_claimed: 3 },
    { id: 'service', position: 1, name: 'Service 10%', quantity: 1, amount_cents: 300, kind: 'adjustment', rate_bp: 1000, flagged: false, claimers: [] },
  ],
  people: [
    { user_id: 'guest', name: 'Ben Guest', avatar_url: null, is_payer: false, food_cents: 1000, adjust_cents: 100, share_cents: 1100, claimed: true, confirmed: false },
    { user_id: 'payer', name: 'Ava Payer', avatar_url: null, is_payer: true, food_cents: 2000, adjust_cents: 200, share_cents: 2200, claimed: true, confirmed: true },
  ],
});
export const collectObligation: Obligation = obligation({
  id: 'obligation-1', event_id: 'event-1', event_title: 'Dinner', event_theme: 'ocean', event_date: '2026-12-11T10:00:00Z',
  role: 'guest', other_user_id: 'payer', other_name: 'Ava Payer', amount_cents: 1234, currency: 'AUD', reason: 'collection',
  status: 'owed', reference: 'WYA-TEST01', excuse: null, excuse_declined: false, created_at: '2026-12-11T10:00:00Z',
  paid_at: null, kind: 'collect', split_id: null, description: 'Dinner', paid_via: null, confirmed_at: null,
});
