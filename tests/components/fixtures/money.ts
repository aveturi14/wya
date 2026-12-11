// Synthetic, typed fixtures for the money and chat cards (#257). Made-up people and amounts only.
import type { Collection } from '@/lib/collections';
import type { Due } from '@/lib/dues';
import type { Obligation } from '@/lib/pledges';
import type { Receipt, ReceiptLine, ReceiptPerson, SplitRow } from '@/lib/receipts';
import type { ChatMessage } from '@/lib/types';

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
    people: [], requests: [], my_request: null, my_obligation_id: null, my_state: null, my_reference: null,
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
