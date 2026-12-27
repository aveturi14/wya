import { Due } from '@/lib/dues';
import { billMoney, firstName } from '@/lib/receipts';

/**
 * The Money tab's maths (J8, #322), kept out of the screens so it can be tested on its own.
 * People think "Gus still owes me", not "split #3" (B5, B6): dues are grouped by person,
 * and each person's amount is what's still open between you, netted. The two totals are
 * not netted: each counts every open due in its direction in full.
 */

/** Still owed, so it counts in the totals: open, or reported paid but not yet confirmed (it stops counting once the person paid confirms it). */
export const counts = (d: Due) => d.state === 'owed' || d.state === 'disputed' || d.state === 'excuse_pending' || d.state === 'awaiting';

/** Signed: positive means they owe you. */
const signed = (d: Due) => (d.direction === 'owed' ? d.amount_cents : -d.amount_cents);

export type Person = {
  id: string;
  name: string | null;
  avatar: string | null;
  /** Open amounts netted: positive = they owe you, negative = you owe them, 0 = square. */
  net: number;
  /** Everything between you, newest first. */
  dues: Due[];
  open: number;
  /** Payments they say they made to you, waiting for you to check. */
  waiting: number;
  /** Bills still being split: estimates, not in the amount yet. */
  pending: number;
};

export function groupPeople(dues: Due[]): Person[] {
  const byId = new Map<string, Person>();
  for (const d of dues) {
    const p = byId.get(d.other_id) ?? { id: d.other_id, name: d.other_name, avatar: d.other_avatar, net: 0, dues: [], open: 0, waiting: 0, pending: 0 };
    p.dues.push(d);
    if (counts(d)) { p.net += signed(d); p.open += 1; }
    if (d.direction === 'owed' && d.state === 'awaiting') p.waiting += 1;
    if (d.state === 'pending') p.pending += 1;
    byId.set(d.other_id, p);
  }
  const people = [...byId.values()];
  for (const p of people) p.dues.sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Not square first, biggest amount first; then by name
  return people.sort((a, b) => Number(a.net === 0) - Number(b.net === 0) || Math.abs(b.net) - Math.abs(a.net)
    || (a.name ?? '').localeCompare(b.name ?? ''));
}

/** The two totals. Money going both ways with one person counts in both, so "You owe" covers every Pay under it. */
export function moneyTotals(people: Person[]) {
  const open = people.flatMap((p) => p.dues).filter(counts);
  const sum = (dir: Due['direction']) => open.reduce((t, d) => t + (d.direction === dir ? d.amount_cents : 0), 0);
  return { owe: sum('owe'), owed: sum('owed') };
}

/** "you owe" / "owes you" / "square": words for the direction, never colour alone (rule 8). */
export const direction = (net: number) => (net > 0 ? 'owes you' : net < 0 ? 'you owe' : 'square');

export const personName = (p: Pick<Person, 'name'>) => firstName(p.name, 'Someone');

/** "Pizza · Board games night": every amount names what it was for and where. */
export const reasonOf = (d: Due) => [d.description, d.description !== d.event_title ? d.event_title : null].filter(Boolean).join(' · ');

export type Need = { due: Due; kind: 'pay' | 'check' | 'tick' };

/** What needs you now: pay what you owe, check a payment someone says they made, tick a bill being split. */
export function needsYou(dues: Due[]): Need[] {
  const needs: Need[] = [];
  for (const d of dues) {
    if (d.direction === 'owe' && (d.state === 'owed' || d.state === 'disputed') && d.obligation_id) needs.push({ due: d, kind: 'pay' });
    else if (d.direction === 'owed' && d.state === 'awaiting') needs.push({ due: d, kind: 'check' });
    else if (d.direction === 'owe' && d.state === 'pending' && d.receipt_id && !d.confirmed) needs.push({ due: d, kind: 'tick' });
  }
  const order = { check: 0, pay: 1, tick: 2 };
  return needs.sort((a, b) => order[a.kind] - order[b.kind] || b.due.created_at.localeCompare(a.due.created_at));
}

/** A short history for one person, newest first: who asked for what, who paid, who confirmed. */
export function history(p: Person, limit = 5) {
  const who = personName(p);
  const lines: { key: string; at: string; text: string }[] = [];
  for (const d of p.dues) {
    if (d.state === 'pending') continue;
    const amt = billMoney(d.amount_cents);
    const owed = d.direction === 'owed';
    lines.push({ key: `${d.key}:asked`, at: d.created_at, text: owed ? `You asked ${who} for ${amt}` : `${who} asked you for ${amt}` });
    if (!d.paid_at) continue;
    const text = d.state === 'paid'
      ? owed ? `${who} paid ${amt}, you confirmed` : `You paid ${amt}, ${who} confirmed`
      : d.state === 'awaiting'
      ? owed ? `${who} says they paid ${amt}` : `You said you paid ${amt}`
      : null;
    if (text) lines.push({ key: `${d.key}:paid`, at: d.paid_at, text });
  }
  return lines.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** The text for Remind: each open amount they owe you, with what it was for and a link to pay it. */
export function remindText(p: Person, payLink: (obligationId: string) => string) {
  const owing = p.dues.filter((d) => d.direction === 'owed' && (d.state === 'owed' || d.state === 'disputed'));
  const lines = owing.map((d) => `${billMoney(d.amount_cents)} for ${reasonOf(d)}${d.obligation_id ? `: ${payLink(d.obligation_id)}` : ''}`);
  return `Hi ${personName(p)}, a quick reminder from wya:\n${lines.join('\n')}`;
}
