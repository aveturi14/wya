import type { Album, Photo } from '@/lib/album';
import type { Receipt } from '@/lib/receipts';
import type { Obligation } from '@/lib/pledges';

export const photo: Photo = { id: 'photo-1', user_id: 'guest', path: 'event/guest/photo-1.jpg', thumb_path: 'event/guest/photo-1_thumb.jpg', width: 800, height: 600, created_at: '2026-12-11T10:00:00Z', uploader_name: 'Ava Guest', uploader_avatar: null };
export const album: Album = { photos: [photo], can_add: true, is_host: false, my_count: 1, per_person: 30, per_event: 300, opens_at: '2020-01-01T00:00:00Z', closes_at: '2099-01-01T00:00:00Z' };
export const urls = { [photo.path]: 'https://example.test/full.jpg', [photo.thumb_path]: 'https://example.test/thumb.jpg' };
export const receipt: Receipt = {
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
};
export const obligation: Obligation = {
  id: 'obligation-1', event_id: 'event-1', event_title: 'Dinner', event_theme: 'ocean', event_date: '2026-12-11T10:00:00Z',
  role: 'guest', other_user_id: 'payer', other_name: 'Ava Payer', amount_cents: 1234, currency: 'AUD', reason: 'collection',
  status: 'owed', reference: 'WYA-TEST01', excuse: null, excuse_declined: false, created_at: '2026-12-11T10:00:00Z',
  paid_at: null, kind: 'collect', split_id: null, description: 'Dinner', paid_via: null, confirmed_at: null,
};
