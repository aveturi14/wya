// #47 on the bill screen: the PayID prompt when sending or locking, and what you see after "I've paid".
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ReceiptScreen from '@/app/receipt/[id]';
import PersonView from '@/components/money/PersonView';
import { groupPeople } from '@/components/money/people';
import type { Receipt } from '@/lib/receipts';
import { due, GARY, HANNAH, line, payerRow, person, receipt, splitRow } from '@/tests/components/support/fixtures';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockBill: Receipt;
let mockUserId = HANNAH;
let mockFocus: () => void;
const mockRpc = jest.fn();
const mockSaveDraft = jest.fn();
const mockConfirm = jest.fn();
const mockAlert = jest.fn();
const mockPush = jest.fn();

jest.mock('@/lib/receipts', () => ({ ...jest.requireActual('@/lib/receipts'), getReceipt: async () => mockBill, receiptPhotoUrl: jest.fn(), saveDraft: (...a: unknown[]) => mockSaveDraft(...a) }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), removeChannel: jest.fn() } }));
jest.mock('@/lib/alert', () => ({ confirmAction: (...a: unknown[]) => mockConfirm(...a), showAlert: (...a: unknown[]) => mockAlert(...a) }));
jest.mock('@/lib/realtime', () => ({ freshChannel: () => { const c: any = { on: () => c, subscribe: () => c }; return c; } }));
jest.mock('@/modules/receipt-ocr', () => ({ __esModule: true, default: null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'key' }));
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));
jest.mock('@/hooks/useObligations', () => ({ useObligations: () => ({ obligations: [], reload: jest.fn() }) }));
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'r1' }),
  useFocusEffect: (cb: () => void) => { mockFocus = cb; require('react').useEffect(cb, [cb]); },
}));

const NO_PAYID = { message: 'Add your PayID so people can pay you', code: 'P0001', hint: 'payid_required' };
const press = async (text: string) => { await act(async () => { fireEvent.press(screen.getByText(text)); }); };
const people = [person({ user_id: HANNAH, name: 'Hannah Host', is_payer: true }), person()];
const draft = () => receipt({ status: 'draft', is_payer: true, people, lines: [line()], total_cents: 2400 });
const claiming = () => receipt({ status: 'claiming', is_payer: true, people, lines: [line()], blockers: [] });

beforeEach(() => {
  jest.clearAllMocks();
  mockUserId = HANNAH;
  mockRpc.mockResolvedValue({ data: null, error: null });
  mockConfirm.mockResolvedValue(true);
});

describe.each([
  ['sending', draft, 'Send to the 1 other person who came', 'send_receipt'],
  ['locking', claiming, 'Lock the split', 'lock_receipt'],
])('%s a bill', (_, make, button, fn) => {
  beforeEach(() => { mockBill = make(); });
  const open = async () => { render(<ReceiptScreen />); await screen.findByText(button); };

  test('BILL-E16 no PayID: asks, then opens the PayID card', async () => {
    mockRpc.mockResolvedValue({ error: NO_PAYID });
    await open();
    await press(button);
    expect(mockConfirm).toHaveBeenCalledWith('Add your PayID first', NO_PAYID.message, 'Add PayID');
    expect(mockPush).toHaveBeenCalledWith('/account?payid=1');
    expect(mockAlert).not.toHaveBeenCalled();
  });

  test('BILL-E16 saying no stays on the bill', async () => {
    mockRpc.mockResolvedValue({ error: NO_PAYID });
    mockConfirm.mockResolvedValue(false);
    await open();
    await press(button);
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText(button)).toBeTruthy();
  });

  test('BILL-E16 back after adding one, the same button finishes the job', async () => {
    mockRpc.mockResolvedValueOnce({ error: NO_PAYID });
    await open();
    await press(button);
    await act(async () => { mockFocus(); }); // returning to the screen reloads it
    await press(button);
    expect(mockRpc.mock.calls.filter(([name]) => name === fn)).toHaveLength(2);
    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });

  test('with a PayID nothing gets in the way', async () => {
    await open();
    await press(button);
    expect(mockRpc).toHaveBeenCalledWith(fn, { p_receipt_id: 'r1' });
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockAlert).not.toHaveBeenCalled();
  });
});

test('BILL-E16 typed changes are still there after coming back from adding a PayID', async () => {
  mockBill = draft();
  mockRpc.mockResolvedValueOnce({ error: NO_PAYID });
  render(<ReceiptScreen />);
  fireEvent.changeText(await screen.findByDisplayValue('Pizza'), 'Pizza, large');
  await press('Send to the 1 other person who came');
  await act(async () => { mockFocus(); });
  expect(screen.getByDisplayValue('Pizza, large')).toBeTruthy();
});

const locked = (mine: Partial<Parameters<typeof splitRow>[0]> & { confirmed?: boolean }) =>
  receipt({ status: 'locked', split: [payerRow(), splitRow(mine)] });

test.each([['payid'], [null]] as const)('a reported share (%s) says Awaiting confirmation to the person who paid', async (paid_via) => {
  mockUserId = GARY;
  mockBill = locked({ status: 'paid', paid_via, confirmed: false });
  render(<ReceiptScreen />);
  expect(await screen.findByText('Awaiting confirmation')).toBeTruthy();
  expect(screen.queryByText(/settled|Marked paid/i)).toBeNull();
  expect(screen.queryByText(/^Pay /)).toBeNull();
});

test('a confirmed share no longer says it is waiting', async () => {
  mockUserId = GARY;
  mockBill = locked({ status: 'paid', paid_via: 'payid', confirmed: true });
  render(<ReceiptScreen />);
  expect(await screen.findByText('Marked paid')).toBeTruthy();
  expect(screen.queryByText('Awaiting confirmation')).toBeNull();
});

test('Money: a share you reported waits for them to confirm, and is not under Settled', () => {
  const [p] = groupPeople([due({ state: 'awaiting', paid_at: '2026-12-02T09:00:00Z' })]);
  render(<PersonView person={p} />);
  expect(screen.getByText(/Waiting for Hannah to confirm/)).toBeTruthy();
  expect(screen.queryByText('Settled')).toBeNull();
});
