// M19 (J10): ticking is instant, rapid taps and undo end where the last tap left them.
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import ReceiptScreen from '@/app/receipt/[id]';
import type { Receipt } from '@/lib/receipts';
import { wineReceipt } from '@/tests/components/support/fixtures';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const line = (id: string, name: string) => ({ ...wineReceipt.lines[0], id, name, quantity: 1, claimers: [] as string[], claims: [], units_claimed: 0 });
const mockBill: Receipt = { ...wineReceipt, lines: [line('pizza', 'Pizza'), line('chips', 'Chips')] };
const mockSaved: string[][] = [];
const mockPending: (() => void)[] = [];
const mockGet = jest.fn(async () => mockBill);

jest.mock('@/lib/receipts', () => ({ ...jest.requireActual('@/lib/receipts'), getReceipt: () => mockGet(), receiptPhotoUrl: jest.fn() }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (_: string, a: { p_item_ids: string[] }) => new Promise((done) => { mockSaved.push(a.p_item_ids); mockPending.push(() => done({ error: null })); }),
    removeChannel: jest.fn(),
  },
}));
jest.mock('@/lib/realtime', () => ({ freshChannel: () => { const c: any = { on: () => c, subscribe: () => c }; return c; } }));
jest.mock('@/modules/receipt-ocr', () => ({ __esModule: true, default: null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'key' }));
jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/components/nav/AppTabBar', () => require('@/tests/components/support/screens').topBar);
jest.mock('@/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('@/hooks/useAuth', () => { const user = { id: 'guest' }; return { useAuth: () => ({ user }) }; });
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'receipt-1' }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

const checked = (name: string) => screen.getByLabelText(`${name}, $30.00`).props.accessibilityState.checked;
const tap = async (name: string) => { await act(async () => { fireEvent.press(screen.getByLabelText(`${name}, $30.00`)); }); };

test('BILL-H1 tick, tick and undo before anything saves: saves go one at a time and the screen never rolls back', async () => {
  render(<ReceiptScreen />);
  await screen.findByLabelText('Pizza, $30.00');
  await tap('Pizza');
  await tap('Chips');
  await tap('Pizza'); // undo, while the first save is still on its way
  expect([checked('Pizza'), checked('Chips')]).toEqual([false, true]);
  expect(mockSaved).toEqual([['pizza']]);
  // The server's answers are stale until the last save: they must not overwrite the screen
  await act(async () => { mockPending.shift()!(); });
  expect([checked('Pizza'), checked('Chips')]).toEqual([false, true]);
  await act(async () => { mockPending.shift()!(); });
  await act(async () => { mockPending.shift()!(); });
  expect(mockSaved).toEqual([['pizza'], ['pizza', 'chips'], ['chips']]);
  expect(mockGet).toHaveBeenCalledTimes(2);
});

test.each([
  ['a mistyped link is "Bill not found" with a way home', { code: '22P02', message: 'invalid input syntax for type uuid' }, 'Go home'],
  ['a failed read keeps Try again', { message: 'Failed to fetch' }, 'Try again'],
])('%s', async (_, error, button) => {
  mockGet.mockRejectedValueOnce(error);
  render(<ReceiptScreen />);
  expect(await screen.findByText(button)).toBeTruthy();
  expect(screen.queryByText(button === 'Go home' ? 'Try again' : 'Go home')).toBeNull();
});
