// Where a bill gets read (#139): on the iPhone only; elsewhere it is typed or pasted.
// OCR-1: nothing reaches the server or the guests until the payer presses Send.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ReceiptScreen from '@/app/receipt/[id]';
import type { Receipt } from '@/lib/receipts';
import { wineReceipt } from '@/tests/components/support/fixtures';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const WORDING = 'Receipt scanning is available in the iPhone app. On the web, type or paste your bill instead.';

let mockOcr: { readRows: jest.Mock } | null = null;
let mockBill: Receipt;
const mockRpc = jest.fn(async (..._a: unknown[]) => ({ error: null }));
const mockInvoke = jest.fn(async () => ({ data: null, error: new Error('no server reader') }));

jest.mock('@/modules/receipt-ocr', () => ({ __esModule: true, get default() { return mockOcr; } }));
jest.mock('@/lib/receipts', () => ({
  ...jest.requireActual('@/lib/receipts'), getReceipt: async () => mockBill, receiptPhotoUrl: async () => 'https://s/photo.jpg',
}));
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), functions: { invoke: () => mockInvoke() }, removeChannel: jest.fn() },
}));
jest.mock('expo-crypto', () => { let n = 0; return { randomUUID: () => `key-${++n}` }; });
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('@/hooks/useAuth', () => { const user = { id: 'me' }; return { useAuth: () => ({ user }) }; });
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'receipt-1' }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

const draft = (patch: Partial<Receipt> = {}): Receipt => ({
  ...wineReceipt, status: 'draft', is_payer: true, scan_source: null, image_path: 'e1/me/a.jpg', lines: [],
  total_cents: 0, printed_subtotal_cents: null, ...patch,
});
const sent = () => mockRpc.mock.calls.map((c) => c[0]);

beforeEach(() => { jest.clearAllMocks(); mockOcr = null; mockBill = draft(); });
afterEach(async () => { await act(async () => {}); });

test('BILL-E18 without the iPhone reader, a photo bill is not read: type or paste it', async () => {
  render(<ReceiptScreen />);
  expect(await screen.findByText(WORDING)).toBeTruthy();
  expect(screen.getByLabelText('Type or paste the bill')).toBeTruthy();
  expect(screen.getByText('See the photo')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
  expect(mockInvoke).not.toHaveBeenCalled();
});

test('BILL-H4 OCR-1 lines scanned on the iPhone stay with the payer until they press Send', async () => {
  mockOcr = { readRows: jest.fn(async () => ['Pizza 24.00', 'TOTAL 24.00']) };
  render(<ReceiptScreen />);
  expect(await screen.findByLabelText('Pizza amount')).toHaveProp('value', '24.00');
  expect(screen.queryByText(WORDING)).toBeNull();
  expect(sent()).toEqual([]);
  fireEvent.press(screen.getByText(/^Send to the/));
  await waitFor(() => expect(sent()).toEqual(['save_receipt_draft', 'send_receipt']));
});

test('BILL-H5 OCR-1 a typed bill is not shared until the payer presses Send', async () => {
  mockBill = draft({ image_path: null, scan_source: 'manual', lines: wineReceipt.lines, total_cents: 3300, printed_subtotal_cents: 3000 });
  render(<ReceiptScreen />);
  expect(await screen.findByLabelText('Wine amount')).toBeTruthy();
  expect(sent()).toEqual([]);
  fireEvent.press(screen.getByText(/^Send to the/));
  await waitFor(() => expect(sent()).toEqual(['save_receipt_draft', 'send_receipt']));
});
