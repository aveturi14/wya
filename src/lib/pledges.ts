// Money owed (the obligations table) and how it's shown. The name is older than splits and collections.

export type ObligationStatus = 'owed' | 'excuse_pending' | 'paid' | 'waived' | 'disputed';
export const OPEN_STATUSES: ObligationStatus[] = ['owed', 'excuse_pending', 'disputed'];

export type Obligation = {
  id: string;
  event_id: string;
  event_title: string;
  event_theme: string;
  event_date: string;
  role: 'guest' | 'host';
  other_user_id: string;
  other_name: string | null;
  amount_cents: number;
  currency: string;
  reason: 'no_show' | 'late_cancel' | 'shared_cost' | 'collection';
  status: ObligationStatus;
  reference: string;
  excuse: string | null;
  excuse_declined: boolean;
  created_at: string;
  paid_at: string | null;
  // 'split' (8.3): a share of a bill someone paid; never blocks RSVPs or counts against reliability
  // 'collect' (stage 1.1): a share of a collection, paid to the organiser by PayID only; same rules as a split
  kind: 'pledge' | 'split' | 'collect';
  split_id: string | null;
  // What a split or collection was for ("Dinner", "Karting at Kart World")
  description: string | null;
  // How it was settled: 'payid' ("I've paid") or 'wallet' (paid from the wya wallet, 9.11)
  paid_via?: 'payid' | 'wallet' | null;
  // Collections only: the organiser confirmed it arrived; a paid share on its way back
  collection_id?: string | null;
  confirmed_at?: string | null;
  refund_requested_at?: string | null;
  refunded_at?: string | null;
  refund_refused_at?: string | null;
};

export const isOpen = (o: Pick<Obligation, 'status'>) => OPEN_STATUSES.includes(o.status);
// Marked paid, and the person owed hasn't said it arrived
export const isAwaiting = (o: Pick<Obligation, 'status' | 'confirmed_at' | 'paid_via'>) =>
  o.status === 'paid' && !o.confirmed_at && o.paid_via !== 'wallet';

// "$5" or "$5.50"
export function formatMoney(cents: number) {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
