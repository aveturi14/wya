// The Money tab's maths (J8, #322): people, totals, Needs you, history and Remind. Flow IDs: PAY-H3, MON-H1, MON-H2.
import { counts, direction, groupPeople, history, moneyTotals, needsYou, remindText } from '@/components/money/people';
import { due, GARY, HANNAH, JO } from '@/tests/components/support/fixtures';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T09:00:00Z`;

test.each([
  ['owed', true], ['disputed', true], ['excuse_pending', true], ['awaiting', true],
  ['paid', false], ['waived', false], ['pending', false],
] as const)('a %s due counts in the totals: %s', (state, yes) => {
  expect(counts(due({ state }))).toBe(yes);
});

test('MON-H1 dues are grouped by person and netted; the totals count each direction in full', () => {
  const people = groupPeople([
    due({ key: 'a', other_id: HANNAH, direction: 'owe', amount_cents: 2000, created_at: at(1) }),
    due({ key: 'b', other_id: HANNAH, direction: 'owed', amount_cents: 500, created_at: at(2) }),
    due({ key: 'c', other_id: GARY, direction: 'owed', state: 'awaiting', amount_cents: 1500 }),
    due({ key: 'd', other_id: GARY, direction: 'owed', state: 'paid', amount_cents: 9999 }),
    due({ key: 'e', other_id: JO, direction: 'owed', kind: 'collect', amount_cents: 3000, collection_id: 'c1' }),
    due({ key: 'f', other_id: JO, direction: 'owe', state: 'pending', amount_cents: 700, receipt_id: 'r1' }),
  ]);
  expect(people.map((p) => [p.id, p.net])).toEqual([[JO, 3000], [HANNAH, -1500], [GARY, 1500]]);
  const hannah = people.find((p) => p.id === HANNAH)!;
  expect(hannah.dues.map((d) => d.key)).toEqual(['b', 'a']);
  expect(people.find((p) => p.id === GARY)).toMatchObject({ waiting: 1, open: 1 });
  expect(people.find((p) => p.id === JO)).toMatchObject({ pending: 1, open: 1 });
  const totals = moneyTotals(people);
  // Hannah's row is netted to -1500, but her $20 and $5 count in full, one in each total
  expect(totals).toEqual({ owe: 2000, owed: 5000 });
  expect(totals.owed - totals.owe).toBe(people.reduce((t, p) => t + p.net, 0));
});

test('MON-H1 a person you are square with stays in the list, last, at zero', () => {
  const people = groupPeople([
    due({ key: 'a', other_id: HANNAH, state: 'paid' }),
    due({ key: 'b', other_id: GARY, direction: 'owed', amount_cents: 100 }),
  ]);
  expect(people.map((p) => [p.id, p.net])).toEqual([[GARY, 100], [HANNAH, 0]]);
  expect(moneyTotals([])).toEqual({ owe: 0, owed: 0 });
  expect([direction(5), direction(-5), direction(0)]).toEqual(['owes you', 'you owe', 'square']);
});

test('PAY-H3 Needs you: checks first, then payments, then bills to tick', () => {
  const needs = needsYou([
    due({ key: 'pay', direction: 'owe', state: 'owed' }),
    due({ key: 'paid', direction: 'owe', state: 'paid' }),
    due({ key: 'mine-awaiting', direction: 'owe', state: 'awaiting' }),
    due({ key: 'check', direction: 'owed', state: 'awaiting' }),
    due({ key: 'tick', direction: 'owe', state: 'pending', receipt_id: 'r1', obligation_id: null, confirmed: false }),
    due({ key: 'ticked', direction: 'owe', state: 'pending', receipt_id: 'r2', obligation_id: null, confirmed: true }),
    due({ key: 'disputed', direction: 'owe', state: 'disputed' }),
  ]);
  expect(needs.map((n) => [n.due.key, n.kind])).toEqual([['check', 'check'], ['pay', 'pay'], ['disputed', 'pay'], ['tick', 'tick']]);
});

test('MON-H2 history says who asked, who paid and who confirmed, newest first', () => {
  const [p] = groupPeople([
    due({ key: 'a', direction: 'owed', amount_cents: 3000, created_at: at(10), other_name: 'Mia Moss' }),
    due({ key: 'b', direction: 'owed', state: 'paid', amount_cents: 1250, created_at: at(1), paid_at: at(3), other_name: 'Mia Moss' }),
    due({ key: 'c', direction: 'owe', state: 'awaiting', amount_cents: 500, created_at: at(5), paid_at: at(6), other_name: 'Mia Moss' }),
  ]);
  expect(history(p).map((l) => l.text)).toEqual([
    'You asked Mia for $30.00', 'You said you paid $5.00', 'Mia asked you for $5.00', 'Mia paid $12.50, you confirmed', 'You asked Mia for $12.50',
  ]);
  expect(history(p, 2)).toHaveLength(2);
});

test('MON-H2 Remind lists what they still owe you, with what for and a link to pay', () => {
  const [p] = groupPeople([
    due({ key: 'a', direction: 'owed', amount_cents: 3000, obligation_id: 'o1', description: 'Dinner', event_title: 'Friday', other_name: 'Mia Moss' }),
    due({ key: 'b', direction: 'owed', state: 'awaiting', amount_cents: 999, other_name: 'Mia Moss' }),
  ]);
  expect(remindText(p, (id) => `https://wya.test/pay/${id}`)).toBe('Hi Mia, a quick reminder from wya:\n$30.00 for Dinner · Friday: https://wya.test/pay/o1');
});
