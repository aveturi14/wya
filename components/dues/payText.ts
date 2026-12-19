import type { Obligation } from '@/lib/pledges';
import { firstName } from '@/lib/receipts';
import { format } from 'date-fns';

/** Every amount names what it was for and which event ("Pizza · Board games night"). Money rule 8. */
export function reasonLine(o: Pick<Obligation, 'description' | 'event_title' | 'kind'>) {
  const what = o.description ?? (o.kind === 'collect' ? 'The collection' : o.kind === 'split' ? 'A bill' : null);
  // A standalone collection's hidden event carries the collection's own title: don't say it twice
  return [what, what !== o.event_title ? o.event_title : null].filter(Boolean).join(' · ');
}

/** The other person's first name, or a plain stand-in. Never guesses a pronoun. */
export const otherName = (o: Pick<Obligation, 'other_name' | 'kind' | 'role'>) =>
  firstName(o.other_name, o.role === 'host' ? 'Someone' : o.kind === 'collect' ? 'the organiser' : 'them');

/** "Sat 20 Dec", or null when the date is missing or unreadable. */
export function shortDay(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : format(d, 'EEE d MMM');
}
