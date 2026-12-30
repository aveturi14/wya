// #472: editing a line keeps what wasn't changed, and a cancelled bill's words stay true. #98: the money terms.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ReceiptScreen from '@/app/receipt/[id]';
import type { Receipt } from '@/lib/receipts';
import { wineReceipt } from '@/tests/components/support/fixtures';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockBill: Receipt;
const mockRpc = jest.fn(async (_fn: string, _args: Record<string, unknown>) => ({ error: null }));

jest.mock('@/lib/receipts', () => ({ ...jest.requireActual('@/lib/receipts'), getReceipt: async () => mockBill, receiptPhotoUrl: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (fn: string, a: Record<string, unknown>) => mockRpc(fn, a), removeChannel: jest.fn() } }));
jest.mock('@/lib/realtime', () => ({ freshChannel: () => { const c: any = { on: () => c, subscribe: () => c }; return c; } }));
jest.mock('@/modules/receipt-ocr', () => ({ __esModule: true, default: null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'key' }));
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: mockUser } }) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'receipt-1' }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
let mockUser = 'payer';

const press = async (text: string) => { await act(async () => { fireEvent.press(screen.getByText(text)); }); };
const edit = async (line: string, field: string, value: string) => {
  mockBill = { ...wineReceipt, is_payer: true };
  mockUser = 'payer';
  mockRpc.mockClear();
  render(<ReceiptScreen />);
  await screen.findByText('Edit the bill');
  await press('Edit the bill');
  await press(line);
  await act(async () => { fireEvent.changeText(screen.getByDisplayValue(field), value); });
  await press('Save');
  return mockRpc.mock.calls[0][1];
};

test('BILL-E37 renaming a line keeps its quantity', async () => {
  expect(await edit('Wine ×3', 'Wine', 'Red wine')).toMatchObject({ p_name: 'Red wine', p_quantity: 3, p_amount_cents: 3000 });
});

test('BILL-E37 changing a price keeps the quantity', async () => {
  expect(await edit('Wine ×3', '30.00', '33')).toMatchObject({ p_quantity: 3, p_amount_cents: 3300 });
});

test('BILL-E37 renaming a surcharge keeps its percentage', async () => {
  expect(await edit('Service 10%', 'Service 10%', 'Service')).toMatchObject({ p_rate_bp: 1000, p_amount_cents: 300 });
});

test('BILL-E37 a typed surcharge amount replaces the percentage', async () => {
  expect((await edit('Service 10%', '3.00', '5')).p_rate_bp).toBeUndefined();
});

const split = (status: string) => wineReceipt.people.map((p) => ({
  user_id: p.user_id, name: p.name, share_cents: p.share_cents, status: p.is_payer ? 'payer' : status, is_payer: p.is_payer,
  obligation_id: null, description: 'Dinner', total_cents: 3300, split_status: 'cancelled',
}));
const cancelled = async (status: string | null, user = 'guest') => {
  mockBill = { ...wineReceipt, status: 'cancelled', is_payer: user === 'payer', split: status ? split(status) : null };
  mockUser = user;
  render(<ReceiptScreen />);
  await screen.findByText('This bill was cancelled');
};

test('BILL-E41 cancelled after someone paid: says to sort it out with the payer', async () => {
  await cancelled('paid');
  screen.getByText('Nothing more is owed. Payments already made are sorted out with Ava, who paid the bill.');
  expect(screen.queryByText(/Nobody owes anything|refund/i)).toBeNull();
});

test('BILL-E41 the payer is told the same about payments made to them', async () => {
  await cancelled('paid', 'payer');
  screen.getByText('Nothing more is owed. Sort out payments already made with the people who paid you.');
});

test('BILL-E41 cancelled with nothing paid still says nobody owes anything', async () => {
  await cancelled('waived');
  screen.getByText('Nobody owes anything for it.');
});

const TERMS = "Costs are set by Ava. wya doesn't hold or move money, and can't issue refunds or settle disputes. For payments, cancellations and refunds, contact Ava directly.";
const shared = async (status: 'claiming' | 'locked', user: string) => {
  mockBill = { ...wineReceipt, status, is_payer: user === 'payer', split: status === 'locked' ? split('owed') : null };
  mockUser = user;
  render(<ReceiptScreen />);
  await screen.findByText(/exact share by PayID/);
};

test.each(['claiming', 'locked'] as const)('BILL-H13 a %s bill shows the money terms once to someone who owes, naming the payer', async (status) => {
  await shared(status, 'guest');
  expect(screen.getAllByText(TERMS)).toHaveLength(1);
});

test('BILL-H13 the payer sees no terms about themselves', async () => {
  await shared('claiming', 'payer');
  expect(screen.queryByText(/Costs are set by/)).toBeNull();
});
