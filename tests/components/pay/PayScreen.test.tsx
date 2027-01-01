// The pay page (M3) and where a debt stands once it's paid (M13), as the person who owes sees it (J9, #323).
// Flow IDs: PAY-H1, PAY-H4, PAY-E1, PAY-E2 (the pay card itself is in media/payid.test.tsx).
import PayScreen from '@/app/pay/[id]';
import SettledCheck from '@/components/dues/SettledCheck';
import { Motion } from '@/constants/motion';
import { HANNAH, obligation } from '@/tests/components/support/fixtures';
import { fireEvent, render, screen } from '@testing-library/react-native';

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
/* eslint-enable @typescript-eslint/no-require-imports */
const mockTitle = jest.fn();
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: (...a: unknown[]) => mockTitle(...a) }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'o1' }),
  useRouter: () => ({ push: mockPush, replace: mockReplace, canGoBack: () => false, back: jest.fn() }),
}));
let mockState: { obligations: object[]; loaded: boolean; error?: unknown } = { obligations: [], loaded: true };
const mockReload = jest.fn();
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ ...mockState, reload: mockReload }) }));
let mockRefund: { collection: object | null; error: unknown; reload: jest.Mock } = { collection: null, error: null, reload: jest.fn() };
jest.mock('@/lib/collections', () => ({ ...jest.requireActual('@/lib/collections'), useCollection: () => mockRefund }));
const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock('@/lib/alert', () => ({ showAlert: jest.fn(), confirmAction: jest.fn(async () => true) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const show = (obligations: object[], loaded = true, error?: unknown) => { mockState = { obligations, loaded, error }; return render(<PayScreen />); };
const debt = (over = {}) => obligation({ other_user_id: HANNAH, description: 'Pizza', reference: 'WYA-ABC123', ...over });

beforeEach(() => {
  jest.clearAllMocks();
  mockRpc.mockResolvedValue({ data: [{ host_name: 'Hannah Host', provider: 'payid', payid: 'hannah@wya.test', reference: 'WYA-ABC123' }], error: null });
});

test('M3: an open debt shows who, how much and what for, the PayID and reference, and one I\'ve paid button', async () => {
  show([debt()]);
  expect(screen.getByText('Pay Hannah')).toBeTruthy();
  expect(screen.getByText('$30.00')).toBeTruthy();
  expect(screen.getByText('Pizza · Seed Dinner Party')).toBeTruthy();
  expect(await screen.findByText('hannah@wya.test')).toBeTruthy();
  expect(screen.getByText('WYA-ABC123')).toBeTruthy();
  expect(screen.getByText("I've paid Hannah")).toBeTruthy();
  expect(mockTitle).toHaveBeenCalledWith('Pay Hannah $30.00');
});

test('the money terms name whoever is being paid, once, and only while there is something to pay', async () => {
  const terms = (who: string) => `Costs are set by ${who}. wya doesn't hold or move money, and can't issue refunds or settle disputes. For payments, cancellations and refunds, contact ${who} directly.`;
  const first = show([debt()]);
  await screen.findByText('hannah@wya.test');
  expect(screen.getAllByText(terms('Hannah'))).toHaveLength(1);
  expect(screen.queryByText(/never holds the money/)).toBeNull();
  first.unmount();
  const unnamed = show([debt({ other_name: null })]);
  expect(screen.getByText(terms("the person you're paying"))).toBeTruthy();
  await screen.findByText('hannah@wya.test');
  unnamed.unmount();
  show([debt({ status: 'paid', paid_via: 'payid', confirmed_at: null })]);
  expect(screen.queryByText(/Costs are set by/)).toBeNull();
});

test('the page links back to the event, or to the collection for a collect share', async () => {
  const first = show([debt()]);
  fireEvent.press(screen.getByText('Open the event'));
  expect(mockPush).toHaveBeenCalledWith('/event/e1');
  await screen.findByText('hannah@wya.test');
  first.unmount();
  show([debt({ kind: 'collect', collection_id: 'c1' })]);
  fireEvent.press(screen.getByText('See the collection'));
  expect(mockPush).toHaveBeenCalledWith('/collect/c1');
  await screen.findByText('hannah@wya.test');
});

test('a disputed debt says it did not arrive and offers I\'ve paid again', async () => {
  show([debt({ status: 'disputed' })]);
  expect(screen.getByText(/Hannah hasn.t received your payment/)).toBeTruthy();
  expect(screen.getByText("I've paid Hannah")).toBeTruthy();
  await screen.findByText('hannah@wya.test');
});

test('PAY-E1 while loading nothing is claimed; a missing, someone else\'s or the payee\'s debt is nothing to pay', () => {
  const loading = show([], false);
  expect(screen.queryByText('Nothing to pay here')).toBeNull();
  loading.unmount();
  const missing = show([]);
  expect(screen.getByText('Nothing to pay here')).toBeTruthy();
  fireEvent.press(screen.getByText('Go home'));
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  missing.unmount();
  show([debt({ role: 'host' })]);
  expect(screen.getByText('Nothing to pay here')).toBeTruthy();
  expect(screen.queryByText("I've paid Hannah")).toBeNull();
});

test('PAY-E12 a failed obligations read offers a retry instead of saying the debt is missing', () => {
  show([], true, { message: 'offline' });
  expect(screen.getByText("Couldn't load this payment")).toBeTruthy();
  expect(screen.queryByText('Nothing to pay here')).toBeNull();
  fireEvent.press(screen.getByText('Try again'));
  expect(mockReload).toHaveBeenCalled();
});

test('PAY-H1: after reporting, the payer waits; there is no confirm action on this page', () => {
  show([debt({ status: 'paid', paid_via: 'payid', confirmed_at: null })]);
  expect(screen.getByText('Waiting for Hannah')).toBeTruthy();
  expect(screen.getByText('Payment to Hannah')).toBeTruthy();
  expect(screen.queryByText("I've paid Hannah")).toBeNull();
  expect(screen.queryByText(/Yes, it's in|Not yet|Got it/)).toBeNull();
  expect(mockRpc).not.toHaveBeenCalled();
});

test('M13: once the person owed confirms, the payer sees Settled with the check and the reason', () => {
  show([debt({ status: 'paid', paid_via: 'payid', confirmed_at: '2026-12-11T00:00:00Z' })]);
  expect(screen.getByText('Settled')).toBeTruthy();
  expect(screen.getByLabelText('Settled')).toBeTruthy();
  expect(screen.getByText('Hannah confirmed it arrived.')).toBeTruthy();
  expect(screen.getByText('$30.00')).toBeTruthy();
  expect(screen.getByText('Pizza · Seed Dinner Party')).toBeTruthy();
});

test.each([
  ['a refund', { status: 'paid', confirmed_at: '2026-12-11T00:00:00Z', refunded_at: '2026-12-12T00:00:00Z' }, 'Refunded', 'Hannah sent your $30.00 back.'],
  ['a waived debt', { status: 'waived' }, 'Nothing owed', 'Hannah let you off $30.00.'],
])('%s', (_, change, title, body) => {
  show([debt(change)]);
  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getByText(body)).toBeTruthy();
  expect(screen.queryByLabelText('Settled')).toBeNull();
});

describe('PAY-E9 a refund asked for on a collect share (#98)', () => {
  const asked = (over = {}) => debt({ kind: 'collect', collection_id: 'c1', status: 'paid', confirmed_at: '2026-12-11T00:00:00Z', refund_requested_at: '2026-12-12T00:00:00Z', ...over });
  const refund = (collection: object | null, error: unknown = null) => { mockRefund = { collection, error, reload: jest.fn() }; };

  test.each([
    ['open', {}, 'Refund asked', "You asked Hannah to send it back. wya doesn't hold it, so talk to Hannah."],
    ['cancelled', {}, 'Refund due', 'Hannah sends it back, not wya. Talk to Hannah.'],
    ['expired', {}, 'Refund due', 'Hannah sends it back, not wya. Talk to Hannah.'],
    ['open', { refund_refused_at: '2026-12-13T00:00:00Z' }, 'No refund', 'Hannah said no. Your $30 stays with Hannah. Questions? Talk to Hannah.'],
    ['open', { refund_refused_at: '2026-12-13T00:00:00Z', refunded_at: '2026-12-14T00:00:00Z' }, 'Refunded', 'Hannah sent your $30.00 back.'],
  ])('%s %j: %s, never Settled', (status, over, title, body) => {
    refund({ status });
    show([asked(over)]);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(body)).toBeTruthy();
    expect(screen.queryByText('Settled')).toBeNull();
  });

  test('says nothing until it knows whether it was asked for or is due, and offers a retry if that fails', () => {
    refund(null);
    const loading = show([asked()]);
    expect(screen.queryByText(/^(Refund|Settled)/)).toBeNull();
    loading.unmount();
    refund(null, { message: 'offline' });
    show([asked()]);
    fireEvent.press(screen.getByText('Try again'));
    expect(mockRefund.reload).toHaveBeenCalled();
  });
});

describe('the drawn check (M13)', () => {
  const reanimated = () => jest.requireMock('react-native-reanimated');

  test('draws its stroke over the slow duration', () => {
    const draw = jest.spyOn(reanimated(), 'withTiming');
    render(<SettledCheck />);
    expect(draw).toHaveBeenCalledWith(1, expect.objectContaining({ duration: Motion.slow }));
    draw.mockRestore();
  });

  test('with Reduce Motion it just appears', () => {
    const still = jest.spyOn(reanimated(), 'useReducedMotion').mockReturnValue(true);
    const draw = jest.spyOn(reanimated(), 'withTiming');
    render(<SettledCheck />);
    expect(draw).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Settled')).toBeTruthy();
    still.mockRestore(); draw.mockRestore();
  });
});
