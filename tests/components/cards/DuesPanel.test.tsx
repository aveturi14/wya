// Your dues (8.18): every debt state in both directions, and only the person owed ever sees Check (#257, J9).
import DuesPanel from '@/components/dues/DuesPanel';
import type { Due } from '@/lib/dues';
import { due, GARY, obligation } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn(), confirmAction: jest.fn(async () => true) }));
// ConfirmPayments (inside the panel) reads the debts from this hook
let mockObligations: object[] = [];
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: mockObligations, reload: jest.fn() }) }));
jest.mock('@/components/ui/Sheet', () => require('@/tests/components/support/sheet'));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

// Gary owes Hannah; the "owed" view is Hannah's, with Gary on the other side
const owedToMe = (over: Partial<Due> = {}) => due({ direction: 'owed', other_id: GARY, other_name: 'Gary Guest', ...over });

beforeEach(() => { mockObligations = []; mockPush.mockReset(); });

// PAY-H7
test.each([
  [false, "You're all square with everyone."],
  [true, 'Nothing owed for this event.'],
])('nothing on it (scoped %s): "%s"', (scoped, text) => {
  render(<DuesPanel dues={[]} scoped={scoped} />);
  expect(screen.getByText(text)).toBeTruthy();
});

// PAY-H3: the debtor's rows
describe('you owe', () => {
  test.each([
    ['owed', 'You owe Hannah', 'To pay', 'Pay Hannah $30.00'],
    ['disputed', 'You owe Hannah', "Didn't arrive", 'Pay Hannah $30.00'],
    ['awaiting', 'You told Hannah you paid', 'Awaiting confirmation', null],
    ['excuse_pending', 'You owe Hannah', 'Excuse sent', null],
  ] as const)('%s: "%s", chip "%s", button %s', (state, headline, chip, button) => {
    render(<DuesPanel dues={[due({ state })]} />);
    expect(screen.getByText(headline)).toBeTruthy();
    expect(screen.getByText(chip)).toBeTruthy();
    if (button) {
      fireEvent.press(screen.getByText(button));
      expect(mockPush).toHaveBeenCalledWith('/pay/o1');
    } else {
      expect(screen.queryByText(/^Pay /)).toBeNull();
    }
  });

  test('the debtor never sees Check, even while their report waits', () => {
    mockObligations = [obligation({ role: 'guest', status: 'paid' })];
    render(<DuesPanel dues={[due({ state: 'awaiting' })]} />);
    expect(screen.getByText('You told Hannah you paid')).toBeTruthy();
    expect(screen.queryByText("Yes, it's in")).toBeNull();
    expect(screen.queryByText('Check')).toBeNull();
  });

  test.each([
    [{ claimed: false }, 'Pick your items', 'Pick what you had'],
    [{ claimed: true, confirmed: false }, 'Not confirmed', 'Confirm $30.00'],
    [{ claimed: true, confirmed: true }, 'Confirmed · not locked', 'See the bill'],
  ])('a bill still being claimed %p: chip "%s", "%s" opens the bill', (over, chip, button) => {
    render(<DuesPanel dues={[due({ kind: 'bill', state: 'pending', receipt_id: 'r1', obligation_id: null, ...over })]} />);
    expect(screen.getByText("You'll owe Hannah")).toBeTruthy();
    expect(screen.getByText(chip)).toBeTruthy();
    expect(screen.getByText('≈ $30.00')).toBeTruthy();
    expect(screen.getByText('+ about $30.00 on bills not locked yet')).toBeTruthy();
    fireEvent.press(screen.getByText(button));
    expect(mockPush).toHaveBeenCalledWith('/receipt/r1');
  });
});

// PAY-H8: the person being paid has no Pay button on their rows
describe('owed to you', () => {
  test.each([
    ['owed', 'Gary owes you', 'To pay'],
    ['disputed', 'Gary owes you', 'Disputed'],
    ['awaiting', 'Gary says they paid', 'Awaiting confirmation'],
    ['pending', 'Gary will owe you', 'Not confirmed'],
  ] as const)('%s: "%s", chip "%s", no Pay', (state, headline, chip) => {
    render(<DuesPanel dues={[owedToMe({ state, claimed: true })]} />);
    expect(screen.getByText(headline)).toBeTruthy();
    expect(screen.getByText(chip)).toBeTruthy();
    expect(screen.queryByText(/^Pay /)).toBeNull();
  });

  test('a reported payment shows Check to the person owed, and its sheet asks (ConfirmPayments on top)', () => {
    mockObligations = [obligation({ role: 'host', status: 'paid', other_name: 'Gary Guest', other_user_id: GARY })];
    render(<DuesPanel dues={[owedToMe({ state: 'awaiting' })]} />);
    expect(screen.getByText('Gary says they paid $30.00')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/Gary says they paid \$30.00. Check your bank/));
    expect(screen.getByText('Did Gary pay you?')).toBeTruthy();
    expect(screen.getByText("Yes, it's in")).toBeTruthy();
    expect(screen.getByText('Not yet')).toBeTruthy();
  });

  test('a confirmed payment no longer asks', () => {
    mockObligations = [obligation({ role: 'host', status: 'paid', confirmed_at: '2026-12-02T00:00:00Z' })];
    render(<DuesPanel dues={[owedToMe({ state: 'paid' })]} />);
    expect(screen.queryByText('Check')).toBeNull();
  });
});

test('totals: open debts each way, pending bills as an estimate', () => {
  render(<DuesPanel dues={[
    due({ key: 'a', state: 'owed', amount_cents: 3000 }),
    due({ key: 'b', state: 'awaiting', amount_cents: 1000 }),
    owedToMe({ key: 'c', state: 'disputed', amount_cents: 2550 }),
    owedToMe({ key: 'd', state: 'pending', amount_cents: 1200 }),
  ]} />);
  // Each total and its row: an awaiting report isn't added to what you owe ($40.00)
  expect(screen.getAllByText('$30.00')).toHaveLength(2);
  expect(screen.queryByText('$40.00')).toBeNull();
  expect(screen.getAllByText('$25.50')).toHaveLength(2);
  expect(screen.getByText('+ about $12.00 on bills not locked yet')).toBeTruthy();
});

// Settled rows fold away under "Settled (n)"
test.each([
  ['owe', 'paid', 'Hannah got your payment', 'Confirmed'],
  ['owe', 'waived', 'Hannah let you off', 'Let off'],
  ['owed', 'paid', "You got Gary's payment", 'Confirmed'],
  ['owed', 'waived', 'You let Gary off', 'Let off'],
] as const)('settled, %s %s: "%s" under Settled', (direction, state, text, chip) => {
  const d = direction === 'owe' ? due({ state }) : owedToMe({ state });
  render(<DuesPanel dues={[d]} />);
  expect(screen.queryByText(text)).toBeNull();
  fireEvent.press(screen.getByText('Settled (1)'));
  expect(screen.getByText(text)).toBeTruthy();
  expect(screen.getByText(chip)).toBeTruthy();
  expect(screen.queryByText(/^Pay |Check/)).toBeNull();
});

// PAY-H9: "Why" for a split and for a bill
test('Why on a split: split evenly between N, Open the event', () => {
  render(<DuesPanel dues={[due()]} />);
  fireEvent.press(screen.getByLabelText('You owe Hannah $30.00. Show why'));
  expect(screen.getByText('Dinner split evenly between 3 people. Hannah paid.')).toBeTruthy();
  fireEvent.press(screen.getByText('Open the event'));
  expect(mockPush).toHaveBeenCalledWith('/event/e1?tab=bills');
});

test('Why on a bill: each item, the extras, Open the bill', () => {
  render(<DuesPanel dues={[due({
    kind: 'bill', receipt_id: 'r1', merchant: 'Slice Bar', extras_cents: 250,
    items: [{ name: 'Pizza', quantity: 1, amount_cents: 2400, shared_by: 2, my_cents: 1200 }, { name: 'Wine', quantity: 3, amount_cents: 3000, shared_by: 1, my_cents: 2000, units: 2 }],
  })]} />);
  fireEvent.press(screen.getByLabelText('You owe Hannah $30.00. Show why'));
  expect(screen.getByText('$12.00')).toBeTruthy();
  expect(screen.getByText(/Wine · 2 of 3/)).toBeTruthy();
  expect(screen.getByText('Share of the surcharges and tips')).toBeTruthy();
  expect(screen.getByText(/Hannah paid at Slice Bar/)).toBeTruthy();
  fireEvent.press(screen.getByText('Open the bill'));
  expect(mockPush).toHaveBeenCalledWith('/receipt/r1');
});

test('Why on a bill nobody has ticked yet', () => {
  render(<DuesPanel dues={[owedToMe({ kind: 'bill', state: 'pending', receipt_id: 'r1', items: [] })]} />);
  fireEvent.press(screen.getByLabelText('Gary will owe you $30.00. Show why'));
  expect(screen.getByText("Gary hasn't ticked anything yet.")).toBeTruthy();
});

test('scoped to one event, the event title is left out', () => {
  render(<DuesPanel dues={[due()]} scoped />);
  expect(screen.queryByText(/Seed Dinner Party/)).toBeNull();
  expect(screen.getByText(/^Dinner · Corner Bistro · /)).toBeTruthy();
});
