// The collect card (stage 1.1): one next step for each role and state (COL-H13), and its progress bar (#257).
import CollectCard, { CollectProgress } from '@/components/collect/CollectCard';
import type { Collection } from '@/lib/collections';
import { collection, counts } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockShowAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: jest.fn(async () => true) }));
// The data hook: the test decides what get_collection returned. collectAction stays real (it calls the mocked rpc).
let mockState: { collection: Collection | null; error: object | null } = { collection: null, error: null };
const mockReload = jest.fn();
jest.mock('@/lib/collections', () => ({
  ...jest.requireActual('@/lib/collections'),
  useCollection: () => ({ ...mockState, loaded: true, reload: mockReload }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const show = (over: Partial<Collection>) => {
  mockState = { collection: collection(over), error: null };
  render(<CollectCard collectionId="c1" />);
};
const ACTIONS = /^(I'm in|Pay |Confirm \d|Refund \d|Mark as booked|\d+ (person wants|people want) in)/;

beforeEach(() => { mockRpc.mockReset(); mockShowAlert.mockReset(); mockReload.mockReset(); mockPush.mockReset(); });

describe('CollectCard: a guest', () => {
  test('can join: "Pay $60" joins and opens the pay page (no second "I\'m in")', async () => {
    mockRpc.mockResolvedValue({ data: 'o-new', error: null });
    show({ can_join: true });
    expect(screen.getByText(/^Asked by Hannah · \$60 each/)).toBeTruthy();
    expect(screen.getByText('Collecting')).toBeTruthy();
    fireEvent.press(screen.getByText('Pay $60'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/pay/o-new'));
    expect(mockRpc).toHaveBeenCalledWith('join_collection', { p_id: 'c1' });
    expect(mockReload).toHaveBeenCalled();
  });

  test('a failed join shows a friendly message, not the raw error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    show({ can_join: true });
    fireEvent.press(screen.getByText('Pay $60'));
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0]).toEqual(["Couldn't join", "Can't reach wya right now. Check your connection and try again."]);
    expect(mockPush).not.toHaveBeenCalled();
  });

  test.each([
    ['in', 'Your share is $60', 'Pay Hannah $60'],
    ['disputed', "Hannah hasn't received your $60", 'Pay Hannah $60'],
    ['says_paid', "You've paid. Hannah hasn't confirmed it yet", null],
    ['confirmed', 'Hannah got your $60', null],
    ['refund_requested', 'You asked Hannah for your $60 back', null],
    ['refunded', 'Hannah refunded your $60', null],
  ] as const)('share %s: "%s", button %s', (state, line, button) => {
    show({ my_state: state, my_obligation_id: 'o-mine' });
    expect(screen.getByText(line)).toBeTruthy();
    if (button) {
      fireEvent.press(screen.getByText(button));
      expect(mockPush).toHaveBeenCalledWith('/pay/o-mine');
    } else {
      expect(screen.queryByText(ACTIONS)).toBeNull();
    }
    // Only the organiser confirms money: a guest never gets Confirm or Got it
    expect(screen.queryByText(/^Confirm \d|Got it/)).toBeNull();
  });

  test('funded: "Funded! Hannah can book now."', () => {
    show({ status: 'funded', my_state: 'confirmed', my_obligation_id: 'o-mine' });
    expect(screen.getByText('Funded')).toBeTruthy();
    expect(screen.getByText('Funded! Hannah can book now.')).toBeTruthy();
    expect(screen.queryByText('Mark as booked')).toBeNull();
  });

  test('not in and can\'t join: no action', () => {
    show({});
    expect(screen.queryByText(ACTIONS)).toBeNull();
  });
});

describe('CollectCard: the organiser', () => {
  test.each([
    ['requests waiting (first)', { requests: 2, to_confirm: 1 }, 'open', '2 people want in'],
    ['one request', { requests: 1 }, 'open', '1 person wants in'],
    ['payments to confirm', { to_confirm: 2, refunds_due: 1 }, 'open', 'Confirm 2 payments'],
    ['one to confirm', { to_confirm: 1 }, 'open', 'Confirm 1 payment'],
    ['refunds due', { refunds_due: 3 }, 'cancelled', 'Refund 3 people'],
    ['funded', {}, 'funded', 'Mark as booked'],
  ] as const)('%s: "%s"', (_, c, status, button) => {
    show({ is_organiser: true, status, counts: counts(c) });
    expect(screen.getByText(/^You asked · \$60 each/)).toBeTruthy();
    fireEvent.press(screen.getByText(button));
    expect(mockPush).toHaveBeenCalledWith('/collect/c1');
    expect(screen.queryByText(/^I'm in|^Pay /)).toBeNull();
  });

  test('open with nothing to do: no action button', () => {
    show({ is_organiser: true });
    expect(screen.queryByText(ACTIONS)).toBeNull();
  });

  test.each([
    ['booked', 'Booked'],
    ['expired', "Didn't fill up"],
    ['cancelled', 'Cancelled'],
  ] as const)('%s shows "%s", no deadline, no action', (status, chip) => {
    show({ is_organiser: true, status });
    expect(screen.getByText(chip)).toBeTruthy();
    expect(screen.getByText('You asked · $60 each')).toBeTruthy();
    expect(screen.queryByText(ACTIONS)).toBeNull();
  });
});

// COL-E36: the card can't load
test('a load error shows "Collecting money" and a friendly reason', () => {
  mockState = { collection: null, error: { message: 'TypeError: Failed to fetch' } };
  render(<CollectCard collectionId="c1" />);
  expect(screen.getByText('Collecting money')).toBeTruthy();
  expect(screen.getByText("Can't reach wya right now. Check your connection and try again.")).toBeTruthy();
});

test('nothing while loading', () => {
  mockState = { collection: null, error: null };
  render(<CollectCard collectionId="c1" />);
  expect(screen.toJSON()).toBeNull();
});

test('tapping the card opens the collection page', () => {
  show({});
  fireEvent.press(screen.getByLabelText('Karting. $60 each. Open'));
  expect(mockPush).toHaveBeenCalledWith('/collect/c1');
});

describe('CollectProgress', () => {
  const progress = (over: Partial<Collection>) => render(<CollectProgress c={collection(over)} />);

  test('confirmed of target, people in and paid', () => {
    progress({ counts: counts({ joined: 3, confirmed: 1, confirmed_cents: 6000 }) });
    expect(screen.getByLabelText('$60 of $240 confirmed')).toBeTruthy();
    expect(screen.getByText('3 in of 8 · 1 paid')).toBeTruthy();
  });

  test('no cap: just "N in"', () => {
    progress({ max_people: null, counts: counts({ joined: 2 }) });
    expect(screen.getByText('2 in · 0 paid')).toBeTruthy();
  });

  // C-3: reported payments aren't counted until the organiser confirms
  test('reports waiting name who has to confirm', () => {
    progress({ counts: counts({ joined: 3, claimed: 3, confirmed: 1 }) });
    expect(screen.getByText('2 waiting for Hannah to confirm')).toBeTruthy();
  });

  test('the organiser reads "waiting for you"', () => {
    progress({ is_organiser: true, counts: counts({ claimed: 1 }) });
    expect(screen.getByText('1 waiting for you to confirm')).toBeTruthy();
  });

  test.each([
    [3, 'Needs 1 more person paid by'],
    [1, 'Needs 3 more people paid by'],
  ])('%i paid of 4 needed: "%s"', (confirmed, text) => {
    progress({ counts: counts({ confirmed }) });
    expect(screen.getByText(new RegExp(`^${text}`))).toBeTruthy();
  });

  test('closed collections show neither line', () => {
    progress({ status: 'funded', counts: counts({ claimed: 5, confirmed: 2 }) });
    expect(screen.queryByText(/waiting for|^Needs/)).toBeNull();
  });
});

// E2: on the event's Money tab the organiser sees each person
test('J10 the organiser sees who paid, who says so and who has not, with one action each', () => {
  const p = (user_id: string, name: string, state: 'confirmed' | 'says_paid' | 'in') =>
    ({ user_id, name, state, avatar_url: null, amount_cents: 6000, obligation_id: `o-${user_id}`, joined_at: '', refund_refused: false, paid_at: null, confirmed_at: null });
  mockState = { collection: collection({ is_organiser: true, counts: counts({ to_confirm: 1 }), people: [p('m', 'Mia Moss', 'confirmed'), p('g', 'Gus Grey', 'says_paid'), p('a', 'Alex Ash', 'in')] }), error: null };
  render(<CollectCard collectionId="c1" detail />);
  expect(screen.getByText('Mia paid')).toBeTruthy();
  expect(screen.getByText('Gus says they paid')).toBeTruthy();
  expect(screen.getByText('Alex · not yet')).toBeTruthy();
  expect(screen.getByLabelText('Remind Alex')).toBeTruthy();
  expect(screen.queryByText('Confirm 1 payment')).toBeNull();
  expect(screen.getByText(/can't delete this event/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Check Gus's payment"));
  expect(mockPush).toHaveBeenCalledWith('/collect/c1');
});
