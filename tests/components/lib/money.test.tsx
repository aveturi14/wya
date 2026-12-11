// Money edge cases (#259) against the real helpers. The spare cent when a bill splits unevenly
// is done by the database (get_receipt / create_split), not in the app: it is tested by
// supabase/tests/phase8 (BILL-H6), so these tests cover what the app computes itself.
import { parseCommand } from '@/lib/commands';
import { MAX_PER_PERSON_CENTS } from '@/lib/collections';
import { billTotal, parseBillText } from '@/lib/billText';
import { formatMoney } from '@/lib/pledges';
import { billMoney, parseCents } from '@/lib/receipts';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/upload', () => ({ uploadFile: jest.fn() }));
jest.mock('@/lib/album', () => ({ shrink: jest.fn() }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptics: {} }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

test.each([
  ['0', 0], ['0.00', 0], ['.5', null], ['5.', null], ['1.005', null], ['12.3', 1230], ['12.34', 1234], ['007', 700],
  ['1e3', null], ['', null], ['abc', null], ['$', null], ['--5', null], ['1,000', 100000], ['-5', -500],
])('BILL-E38 parseCents(%j) = %s', (text, expected) => {
  expect(parseCents(text)).toBe(expected);
});

// A comma with 1 to 2 digits at the end is a decimal comma (as /split reads it); groups of three are thousands (#291).
test.each([['12,50', 1250], ['12,5', 1250], ['$1,5', 150], ['-12,50', -1250], ['1,234.50', 123450], ['1,234', 123400], ['12,345,678', 1234567800]])(
  'BILL-E38 parseCents(%j) = %s (commas)', (text, expected) => {
    expect(parseCents(text)).toBe(expected);
  });

test.each(['1,23,4', '1,2345', '12,50.00', '1.234,50', '1234,567', ',50', '12,', '1,,234'])('BILL-E38 parseCents refuses the ambiguous %j', (text) => {
  expect(parseCents(text)).toBeNull();
});

test('BILL-E38 a decimal comma reads the same in parseCents as in /split (12,5 is $12.50)', () => {
  const split = parseCommand('/split 12,5 Dinner', false);
  expect(split).toMatchObject({ name: 'split', totalCents: 1250 });
  expect(parseCents('12,5')).toBe(1250);
});

test('BILL-E38 negative amounts parse (discounts); the database refuses a negative or zero total', () => {
  expect(parseCents('-12.50')).toBe(-1250);
  expect(Object.is(parseCents('-0'), -0)).toBe(true); // harmless: -0 === 0
});

test.each([
  [0, '$0'], [1, '$0.01'], [99, '$0.99'], [100, '$1'], [150, '$1.50'], [19999, '$199.99'], [20000, '$200'],
  [MAX_PER_PERSON_CENTS + 1, '$200.01'], [1_000_000, '$10000'],
])('formatMoney(%i) = %s (no flow ID: shared helper)', (cents, text) => {
  expect(formatMoney(cents)).toBe(text);
});

test.each([[0, '$0.00'], [1, '$0.01'], [100, '$1.00'], [1_000_000, '$10000.00'], [-1, '-$0.01'], [-100000, '-$1000.00']])('BILL-H1 billMoney(%i) = %s', (cents, text) => {
  expect(billMoney(cents)).toBe(text);
});

test('COL-E3 the collect form limit is the database check: between $1 and $200 a person', () => {
  // 20001 is the number the form refuses and create_collection rejects (collection_links.sql, check 100..20000)
  expect(MAX_PER_PERSON_CENTS).toBe(20000);
});

test.each([
  ['/split 120 Dinner', { name: 'split', totalCents: 12000, description: 'Dinner' }],
  ['/split $45.50 taxi', { name: 'split', totalCents: 4550, description: 'taxi' }],
  ['/split 30', { name: 'split', totalCents: 3000, description: 'Shared cost' }],
  ['/split 0.01 coin', { name: 'split', totalCents: 1, description: 'coin' }],
  ['/split 10000 limit', { name: 'split', totalCents: 1_000_000, description: 'limit' }],
  ['/split 12,5 comma', { name: 'split', totalCents: 1250, description: 'comma' }],
])('BILL-H1 %s', (text, expected) => {
  expect(parseCommand(text, false)).toEqual(expected);
});

test.each(['/split 0', '/split 0.00 free', '/split 10000.01 big', '/split 10001', '/split -5 refund', '/split abc'])('BILL-E14 "%s" is refused with a message', (text) => {
  expect(parseCommand(text, false)).toMatchObject({ name: 'error' });
});

test('BILL-H5 a typed bill that adds up: the total equals the sum of its lines', () => {
  const bill = parseBillText('pizza 24.50, 2 beers 26, tip 3.10, discount -4.60');
  expect(bill.lines.map((l) => l.amount_cents)).toEqual([2450, 2600, 310, -460]);
  expect(billTotal(bill.lines)).toBe(4900);
});

test.each([
  // [items, percent, expected adjustment cents]: Math.round half-up on the cent
  ['pizza 10.05, service 10%', 101],   // 100.5 → 101
  ['pizza 10.04, service 10%', 100],   // 100.4 → 100
  ['pizza 0.05, service 10%', 1],      // 0.5 → 1
  ['pizza 0.04, service 10%', null],   // rounds to $0: no line is made
  ['pizza 30, service 3.5%', 105],
  ['pizza 30, discount 10%', -300],    // a discount percent is always negative
])('BILL-E37 percent surcharge on "%s" is %s cents', (text, cents) => {
  const adj = parseBillText(text).lines.filter((l) => l.kind === 'adjustment');
  if (cents == null) expect(adj).toEqual([]);
  else expect(adj.map((l) => l.amount_cents)).toEqual([cents]);
});

test('BILL-E38 a line with no amount is skipped, never turned into $0', () => {
  const bill = parseBillText('pizza, beer 12');
  expect(bill.skipped).toEqual(['pizza']);
  expect(bill.lines.map((l) => l.amount_cents)).toEqual([1200]);
});

test('BILL-E38 an adjustment of $0 is dropped but a $0 item is kept for the payer to see', () => {
  const bill = parseBillText('water 0, tip 0');
  expect(bill.lines.map((l) => [l.name, l.amount_cents])).toEqual([['water', 0]]);
});

test('BILL-E15 a negative item (not an adjustment word) becomes an adjustment, so items stay non-negative', () => {
  const bill = parseBillText('pizza 20, refund -5');
  expect(bill.lines.find((l) => l.name === 'refund')).toMatchObject({ kind: 'adjustment', amount_cents: -500 });
  expect(billTotal(bill.lines)).toBe(1500);
});
