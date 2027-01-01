// The Money tab (M1, D6) and one person (M2), J8 #322. Flow IDs: PAY-H3, PAY-E8, HOME-H7, MON-H1, MON-H2, MON-H3.
import MoneyScreen from '@/app/(tabs)/money';
import DuesRedirect from '@/app/dues';
import PersonScreen from '@/app/money/[id]';
import type { Due } from '@/lib/dues';
import { due, GARY, HANNAH, JO } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Platform, Share } from 'react-native';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/ui/Screen', () => require('@/tests/components/support/screens').screen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/components/money/AskSheet', () => ({ __esModule: true, default: ({ visible }: { visible: boolean }) => { const { Text } = require('react-native'); return visible ? <Text>[ask sheet]</Text> : null; } }));
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide }) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: [], reload: jest.fn() }) }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/lib/links', () => ({ webUrl: (path: string) => `https://wya.test/${path}` }));
const mockPush = jest.fn();
const mockRedirect = jest.fn();
let mockId = GARY;
jest.mock('expo-router', () => ({
  Redirect: (props: { href: string }) => { mockRedirect(props.href); return null; },
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: mockId }),
}));
let mockDues: { dues: Due[] | null; error: unknown; reload: jest.Mock } = { dues: [], error: null, reload: jest.fn() };
jest.mock('@/lib/dues', () => ({ ...jest.requireActual('@/lib/dues'), useDues: () => mockDues }));

let mockCollections: object[] = [];
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), useMyCollections: () => ({ collections: mockCollections }) }));

const set = (dues: Due[] | null, error: unknown = null) => { mockDues = { dues, error, reload: jest.fn() }; };
const cents = (text: string) => Math.round(Number(text.replace(/[^0-9.]/g, '')) * 100);

// Hana is owed $20, Gus says he paid $15, Mia owes $30 from a bill and paid $12.50 for pizza earlier
const MIA = JO;
const sample = () => [
  due({ key: 'hana', other_id: HANNAH, other_name: 'Hana Ito', direction: 'owe', state: 'owed', amount_cents: 2000, obligation_id: 'o-hana', description: 'Deposit', event_title: 'Friday dinner', kind: 'collect', collection_id: 'c1' }),
  due({ key: 'gus', other_id: GARY, other_name: 'Gus Grey', direction: 'owed', state: 'awaiting', amount_cents: 1500, obligation_id: 'o-gus', description: 'Pizza', event_title: 'Board games night', paid_at: '2026-12-02T09:00:00Z' }),
  due({ key: 'mia', other_id: MIA, other_name: 'Mia Moss', direction: 'owed', state: 'owed', amount_cents: 3000, obligation_id: 'o-mia', description: 'Your share of the bill', event_title: 'Friday dinner', receipt_id: 'r1', kind: 'bill' }),
  due({ key: 'mia-old', other_id: MIA, other_name: 'Mia Moss', direction: 'owed', state: 'paid', amount_cents: 1250, obligation_id: 'o-mia2', description: 'Pizza', event_title: 'Board games night', paid_at: '2026-11-29T09:00:00Z', created_at: '2026-11-28T09:00:00Z' }),
];

beforeEach(() => { jest.clearAllMocks(); mockCollections = []; mockWide = false; mockId = GARY; Platform.OS = 'ios'; });

test('PAY-E8 a failed first load says so with Try again, not "all square"', () => {
  set(null, { message: 'Failed to fetch' });
  render(<MoneyScreen />);
  expect(screen.getByText("Couldn't load your money")).toBeTruthy();
  expect(screen.queryByText("You're all square")).toBeNull();
  fireEvent.press(screen.getByText('Try again'));
  expect(mockDues.reload).toHaveBeenCalled();
});

test('the first load shows a spinner, not totals or "all square"', () => {
  set(null);
  render(<MoneyScreen />);
  expect(screen.queryByText('You owe')).toBeNull();
  expect(screen.queryByText("You're all square")).toBeNull();
});

test('nothing between you and anyone: zero totals and all square', () => {
  set([]);
  render(<MoneyScreen />);
  expect(screen.getAllByText('$0.00')).toHaveLength(2);
  expect(screen.getByText("You're all square")).toBeTruthy();
});

test('MON-H4 a refund someone asked for needs you, even when everything else is square, and counts in neither total', () => {
  const ask = { id: 'c7', title: 'Lift passes', role: 'organiser', refund_requests: 1, refund_requester_name: 'Gus Grey', per_person_cents: 6000 };
  mockCollections = [ask, { ...ask, id: 'c8', role: 'member' }, { ...ask, id: 'c9', refund_requests: 0 }];
  set([]);
  render(<MoneyScreen />);
  expect(screen.getAllByText('$0.00')).toHaveLength(2);
  expect(screen.getByText("You're all square")).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Gus asked for $60 back. Lift passes. Answer')); // the only one
  expect(mockPush).toHaveBeenCalledWith('/collect/c7?answer=1');
});

test('MON-H1 with money one way per person, the totals match the rows, each with words for its direction', () => {
  set(sample());
  render(<MoneyScreen />);
  expect(screen.getByRole('header', { name: 'Money' })).toBeTruthy();
  const rows = [['Hana', '$20.00', 'you owe'], ['Gus', '$15.00', 'owes you'], ['Mia', '$30.00', 'owes you']];
  for (const [who, amount, words] of rows) {
    const row = screen.getByLabelText(new RegExp(`^${who}: ${words} \\${amount}`));
    expect(within(row).getByText(amount)).toBeTruthy();
    expect(within(row).getByText(words)).toBeTruthy();
  }
  const owe = rows.filter((r) => r[2] === 'you owe').reduce((t, r) => t + cents(r[1]), 0);
  const owed = rows.filter((r) => r[2] === 'owes you').reduce((t, r) => t + cents(r[1]), 0);
  // Collections count (the get_my_dues fix): Hana's $20 is a collection share
  expect(owe).toBe(2000);
  expect(owed).toBe(4500);
  // "$20.00" is Hana's row and the You owe total; "$45.00" only the Owed to you total
  expect(screen.getAllByText('$20.00')).toHaveLength(2);
  expect(screen.getAllByText('$45.00')).toHaveLength(1);
  expect(screen.getByText('1 waiting for you')).toBeTruthy();
});

test('MON-H1 money both ways with one person counts in full in each total; the row and page stay netted', () => {
  set([...sample(), due({ key: 'hana-owes', other_id: HANNAH, other_name: 'Hana Ito', direction: 'owed', state: 'owed', amount_cents: 3000, obligation_id: 'o-hana2', description: 'Tickets', event_title: 'Friday dinner' })]);
  render(<MoneyScreen />);
  // You owe is Hana's $20 (her row is netted, so only the total says it); owed is Gus $15 + Mia $30 + Hana $30
  expect(screen.getByText('$20.00')).toBeTruthy();
  expect(screen.getByText('$75.00')).toBeTruthy();
  expect(screen.getByLabelText(/^Hana: owes you \$10\.00/)).toBeTruthy();
  expect(screen.getByText('Pay Hana $20.00')).toBeTruthy();
  mockId = HANNAH;
  render(<PersonScreen />);
  expect(screen.getByText('Hana owes you')).toBeTruthy();
  expect(screen.getByText('$10.00')).toBeTruthy();
  expect(screen.getByLabelText(/^Tickets, .*\$30\.00 owes you$/)).toBeTruthy();
  expect(screen.getByLabelText(/^Deposit, .*\$20\.00 you owe$/)).toBeTruthy();
});

test('PAY-H3 a bill to tick asks "What did you have?" with no amount (#405)', () => {
  // Nothing ticked yet, so the share is $0.00
  set([due({ key: 'tick', other_id: HANNAH, other_name: 'Hana Ito', direction: 'owe', state: 'pending', amount_cents: 0, receipt_id: 'r9', obligation_id: null, confirmed: false, kind: 'bill' })]);
  render(<MoneyScreen />);
  expect(screen.getByText('What did you have?')).toBeTruthy();
  expect(screen.queryByText(/about \$0\.00/)).toBeNull(); // the two totals may still read $0.00
  fireEvent.press(screen.getByLabelText(/^What did you have\?/));
  expect(mockPush).toHaveBeenCalledWith('/receipt/r9');
});

test('PAY-H3 Needs you: Pay opens the pay page; Check on a collection opens the collection', () => {
  set(sample());
  render(<MoneyScreen />);
  expect(screen.getByText('Pay Hana $20.00')).toBeTruthy();
  expect(screen.getByText('Deposit · Friday dinner')).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Pay Hana \$20\.00/));
  expect(mockPush).toHaveBeenCalledWith('/pay/o-hana');
  set([due({ key: 'k', direction: 'owed', state: 'awaiting', collection_id: 'c9', kind: 'collect', other_name: 'Gus Grey', amount_cents: 1500 })]);
  screen.rerender(<MoneyScreen />);
  fireEvent.press(screen.getByLabelText(/^Gus says they paid \$15\.00/));
  expect(mockPush).toHaveBeenCalledWith('/collect/c9');
});

test('MON-H2 on a phone a person opens on their own page', () => {
  set(sample());
  render(<MoneyScreen />);
  fireEvent.press(screen.getByLabelText(/^Mia:/));
  expect(mockPush).toHaveBeenCalledWith(`/money/${MIA}`);
});

test('MON-H3 on a laptop the people sit left and the selected person right', () => {
  mockWide = true;
  set(sample());
  render(<MoneyScreen />);
  // The first person (largest amount) is selected to start
  expect(screen.getByText('Your share of the bill')).toBeTruthy();
  expect(screen.getByText('Remind Mia')).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Hana:/));
  expect(mockPush).not.toHaveBeenCalled();
  expect(screen.getByText('Deposit')).toBeTruthy();
  expect(screen.queryByText('Remind Hana')).toBeNull();
});

test('MON-H2 one person: the amount in words, open and settled items with event and reason, and a short history', () => {
  mockId = MIA;
  set(sample());
  render(<PersonScreen />);
  expect(screen.getByRole('header', { name: 'Mia' })).toBeTruthy();
  expect(screen.getByText('Mia owes you')).toBeTruthy();
  // The big amount, and the open bill it's made of
  expect(screen.getAllByText('$30.00')).toHaveLength(2);
  expect(screen.getByText('Open')).toBeTruthy();
  expect(screen.getByText('Friday dinner · From the receipt')).toBeTruthy();
  expect(screen.getByText('Settled')).toBeTruthy();
  expect(screen.getByText('Board games night · Paid 29 Nov')).toBeTruthy();
  expect(screen.getByText(/^Mia paid \$12\.50, you confirmed/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Your share of the bill/));
  expect(mockPush).toHaveBeenCalledWith('/receipt/r1');
});

test('MON-H2 Remind hands a filled-in message to the share sheet, only while they owe you', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  mockId = MIA;
  set(sample());
  render(<PersonScreen />);
  fireEvent.press(screen.getByLabelText('Remind Mia'));
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('$30.00 for Your share of the bill · Friday dinner') }));
  mockId = HANNAH;
  screen.rerender(<PersonScreen />);
  expect(screen.getByText('You owe Hana')).toBeTruthy();
  expect(screen.queryByLabelText('Remind Hana')).toBeNull();
});

test('MON-H2 Remind on the web copies the message when there is no share sheet', async () => {
  Platform.OS = 'web';
  jest.spyOn(Share, 'share').mockRejectedValue(new Error('not supported'));
  const { setStringAsync } = jest.requireMock('expo-clipboard');
  mockId = MIA;
  set(sample());
  render(<PersonScreen />);
  fireEvent.press(screen.getByLabelText('Remind Mia'));
  await waitFor(() => expect(setStringAsync).toHaveBeenCalledWith(expect.stringContaining('Hi Mia')));
});

test('a person with nothing between you says so', () => {
  mockId = 'u-nobody';
  set(sample());
  render(<PersonScreen />);
  expect(screen.getByText('Nothing between you')).toBeTruthy();
});

test('HOME-H7 the old /dues link redirects to the Money tab', () => {
  render(<DuesRedirect />);
  expect(mockRedirect).toHaveBeenCalledWith('/(tabs)/money');
});

test('J10 "Ask for money" opens the sheet, even with nothing owed', () => {
  set([]);
  render(<MoneyScreen />);
  expect(screen.queryByText('[ask sheet]')).toBeNull();
  fireEvent.press(screen.getByText('Ask for money'));
  expect(screen.getByText('[ask sheet]')).toBeTruthy();
});
