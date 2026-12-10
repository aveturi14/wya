import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import BillsTab from '@/components/receipts/BillsTab';

const mockOrder = jest.fn(); const mockSelect = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ select: (...args: unknown[]) => mockSelect(...args) }) } }));
jest.mock('@/lib/dues', () => ({ useDues: () => ({ dues: [], reload: jest.fn() }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks(); mockOrder.mockResolvedValue({ data: [], error: null });
  mockSelect.mockImplementation(() => ({ eq: () => ({ order: mockOrder }) }));
});
afterEach(async () => { await act(async () => {}); });
const props = { eventId: 'event-1', myId: 'guest', canStart: true, onStart: jest.fn(), starting: false, obligations: [], version: 0 };

test('BILL-E30 failed list shows a friendly error and retry recovers to the empty state', async () => {
  mockOrder.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
  render(<BillsTab {...props} />); await screen.findByText("Couldn't load the bills");
  expect(screen.getByText(/Check your connection/)).toBeTruthy(); expect(screen.queryByText('No bills yet')).toBeNull();
  mockOrder.mockResolvedValue({ data: [], error: null }); fireEvent.press(screen.getByText('Try again'));
  await screen.findByText('No bills yet'); expect(screen.queryByText("Couldn't load the bills")).toBeNull();
});

test('BILL-H5 / BILL-H4 native bill entry choices call the matching parent action', async () => {
  const onStart = jest.fn(); render(<BillsTab {...props} onStart={onStart} />); await screen.findByText('No bills yet');
  fireEvent.press(screen.getByText('Type it in')); expect(onStart).toHaveBeenLastCalledWith('manual');
  fireEvent.press(screen.getByText('Scan receipt')); expect(onStart).toHaveBeenLastCalledWith('camera');
  fireEvent.press(screen.getByText('Use a photo you took')); expect(onStart).toHaveBeenLastCalledWith('library');
});

test('BILL-E29 no bill creation action when the parent denies access', async () => {
  render(<BillsTab {...props} canStart={false} />); await screen.findByText('No bills yet');
  expect(screen.queryByText('Add a bill')).toBeNull(); expect(screen.queryByText('Type it in')).toBeNull();
});

test('BILL-H10 changing the version reloads both lists', async () => {
  const view = render(<BillsTab {...props} />); await screen.findByText('No bills yet'); expect(mockOrder).toHaveBeenCalledTimes(2);
  view.rerender(<BillsTab {...props} version={1} />); await waitFor(() => expect(mockOrder).toHaveBeenCalledTimes(4));
});
